import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';
import { resetRateLimits } from './resetRateLimits';

const app = createApp();
// A valid UUID that nothing has.
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const HOUR_MS = 60 * 60 * 1000;

let ownerToken: string;
let otherToken: string;
let applicationId: string;

function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * HOUR_MS).toISOString();
}

function remindersPath(id = applicationId): string {
  return `/api/v1/applications/${id}/reminders`;
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createUserWithApplication(email: string) {
  const user = await prisma.user.create({ data: { email, googleId: `google-${email}` } });
  const application = await prisma.application.create({
    data: { userId: user.id, company: 'Acme', role: 'Backend Engineer' },
  });
  return { token: signAccessToken(user.id), applicationId: application.id };
}

async function createReminder(body: object = { remindAt: hoursFromNow(1) }) {
  const res = await request(app).post(remindersPath()).set(auth(ownerToken)).send(body);
  expect(res.status).toBe(201);
  return res.body.data.reminder as { id: string };
}

beforeEach(async () => {
  await resetDatabase();
  await resetRateLimits();
  const owner = await createUserWithApplication('owner@example.com');
  ownerToken = owner.token;
  applicationId = owner.applicationId;
  otherToken = (await createUserWithApplication('other@example.com')).token;
});
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

describe('POST /applications/:id/reminders', () => {
  it('creates the reminder and returns its location', async () => {
    const remindAt = hoursFromNow(24);

    const res = await request(app)
      .post(remindersPath())
      .set(auth(ownerToken))
      .send({ remindAt, note: '  Ask about the team  ' });

    expect(res.status).toBe(201);
    expect(res.body.data.reminder).toEqual({
      id: expect.any(String),
      remindAt,
      note: 'Ask about the team',
      sentAt: null,
      failedAt: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(res.headers.location).toBe(`${remindersPath()}/${res.body.data.reminder.id}`);
  });

  it.each([
    ['remindAt in the past', { remindAt: hoursFromNow(-1) }, 'remindAt'],
    ['remindAt missing', {}, 'remindAt'],
    ['remindAt without a time zone', { remindAt: '2030-01-01T09:00:00' }, 'remindAt'],
    ['an empty note', { remindAt: hoursFromNow(1), note: '   ' }, 'note'],
    ['a note that is too long', { remindAt: hoursFromNow(1), note: 'x'.repeat(501) }, 'note'],
  ])('rejects %s', async (_case, body, field) => {
    const res = await request(app).post(remindersPath()).set(auth(ownerToken)).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([expect.objectContaining({ field })]);
  });

  it('rejects a malformed application id', async () => {
    const res = await request(app)
      .post(remindersPath('not-a-uuid'))
      .set(auth(ownerToken))
      .send({ remindAt: hoursFromNow(1) });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'params.id' })]);
  });

  it('requires a token', async () => {
    const res = await request(app).post(remindersPath()).send({ remindAt: hoursFromNow(1) });

    expect(res.status).toBe(401);
  });

  it.each([
    ["another user's application", () => remindersPath()],
    ['a missing application', () => remindersPath(MISSING_ID)],
  ])('returns 404 for %s', async (_case, path) => {
    const res = await request(app)
      .post(path())
      .set(auth(otherToken))
      .send({ remindAt: hoursFromNow(1) });

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Application not found' });
    expect(await prisma.reminder.count()).toBe(0);
  });
});

describe('GET /applications/:id/reminders', () => {
  it('lists the reminders soonest first', async () => {
    const later = await createReminder({ remindAt: hoursFromNow(48) });
    const sooner = await createReminder({ remindAt: hoursFromNow(1) });

    const res = await request(app).get(remindersPath()).set(auth(ownerToken));

    expect(res.status).toBe(200);
    expect(res.body.data.reminders.map((reminder: { id: string }) => reminder.id)).toEqual([
      sooner.id,
      later.id,
    ]);
  });

  it('returns an empty list when there are none', async () => {
    const res = await request(app).get(remindersPath()).set(auth(ownerToken));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { reminders: [] } });
  });

  it('rejects a malformed application id', async () => {
    const res = await request(app).get(remindersPath('not-a-uuid')).set(auth(ownerToken));

    expect(res.status).toBe(400);
  });

  it('requires a token', async () => {
    const res = await request(app).get(remindersPath());

    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's application", async () => {
    await createReminder();

    const res = await request(app).get(remindersPath()).set(auth(otherToken));

    expect(res.status).toBe(404);
  });
});

describe('DELETE /applications/:id/reminders/:reminderId', () => {
  it('deletes the reminder', async () => {
    const { id } = await createReminder();

    const res = await request(app).delete(`${remindersPath()}/${id}`).set(auth(ownerToken));

    expect(res.status).toBe(204);
    expect(await prisma.reminder.count()).toBe(0);
  });

  it('rejects a malformed reminder id', async () => {
    const res = await request(app).delete(`${remindersPath()}/not-a-uuid`).set(auth(ownerToken));

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      expect.objectContaining({ field: 'params.reminderId' }),
    ]);
  });

  it('requires a token', async () => {
    const { id } = await createReminder();

    const res = await request(app).delete(`${remindersPath()}/${id}`);

    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's reminder", async () => {
    const { id } = await createReminder();

    const res = await request(app).delete(`${remindersPath()}/${id}`).set(auth(otherToken));

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Reminder not found' });
    expect(await prisma.reminder.count()).toBe(1);
  });

  it('returns 404 when the reminder belongs to a different application', async () => {
    const { id } = await createReminder();
    const otherApplication = await request(app)
      .post('/api/v1/applications')
      .set(auth(ownerToken))
      .send({ company: 'Globex', role: 'SRE' });

    const res = await request(app)
      .delete(`${remindersPath(otherApplication.body.data.application.id)}/${id}`)
      .set(auth(ownerToken));

    expect(res.status).toBe(404);
    expect(await prisma.reminder.count()).toBe(1);
  });
});

describe('deleting an application', () => {
  it('deletes its reminders', async () => {
    await createReminder();

    await request(app).delete(`/api/v1/applications/${applicationId}`).set(auth(ownerToken));

    expect(await prisma.reminder.count()).toBe(0);
  });
});
