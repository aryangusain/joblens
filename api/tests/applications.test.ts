import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';

const app = createApp();
const BASE = '/api/v1/applications';
// A valid UUID that no application has.
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

const newApplication = { company: 'Acme', role: 'Backend Engineer' };

let ownerToken: string;
let otherToken: string;

async function createUserToken(email: string): Promise<string> {
  const user = await prisma.user.create({ data: { email, passwordHash: 'fake-hash' } });
  return signAccessToken(user.id);
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createApplication(token: string, body: object = newApplication) {
  const res = await request(app).post(BASE).set(auth(token)).send(body);
  expect(res.status).toBe(201);
  return res.body.data.application as { id: string; status: string };
}

function countEvents(applicationId: string) {
  return prisma.statusEvent.count({ where: { applicationId } });
}

beforeEach(async () => {
  await resetDatabase();
  ownerToken = await createUserToken('owner@example.com');
  otherToken = await createUserToken('other@example.com');
});
afterAll(() => prisma.$disconnect());

describe('POST /applications', () => {
  it('creates the application with defaults and returns its location', async () => {
    const res = await request(app).post(BASE).set(auth(ownerToken)).send(newApplication);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`${BASE}/${res.body.data.application.id}`);
    // Exact match, so a leaked userId would fail the test.
    expect(res.body).toEqual({
      data: {
        application: {
          id: expect.any(String),
          company: 'Acme',
          role: 'Backend Engineer',
          status: 'APPLIED',
          appliedAt: expect.any(String),
          jobUrl: null,
          location: null,
          notes: null,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      },
    });
  });

  it('accepts every optional field', async () => {
    const body = {
      ...newApplication,
      status: 'WISHLIST',
      appliedAt: '2026-12-01T09:00:00.000Z',
      jobUrl: 'https://acme.example/jobs/1',
      location: 'Remote',
      notes: 'Referred by a friend',
    };

    const application = await createApplication(ownerToken, body);

    expect(application).toMatchObject(body);
  });

  it('records the starting status as the first history event', async () => {
    const application = await createApplication(ownerToken, { ...newApplication, status: 'OA' });

    const events = await prisma.statusEvent.findMany({ where: { applicationId: application.id } });
    expect(events).toEqual([expect.objectContaining({ fromStatus: null, toStatus: 'OA' })]);
  });

  it('returns 400 for invalid fields', async () => {
    const res = await request(app)
      .post(BASE)
      .set(auth(ownerToken))
      .send({ company: '  ', status: 'HIRED', appliedAt: 'yesterday', jobUrl: 'ftp://x.y' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((detail: { field: string }) => detail.field);
    expect(fields).toEqual(
      expect.arrayContaining(['company', 'role', 'status', 'appliedAt', 'jobUrl']),
    );
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post(BASE).send(newApplication);

    expect(res.status).toBe(401);
  });
});

describe('GET /applications/:id', () => {
  it('returns the application with its history, oldest first', async () => {
    const { id } = await createApplication(ownerToken);
    await request(app).patch(`${BASE}/${id}`).set(auth(ownerToken)).send({ status: 'OA' });
    await request(app).patch(`${BASE}/${id}`).set(auth(ownerToken)).send({ status: 'INTERVIEW' });

    const res = await request(app).get(`${BASE}/${id}`).set(auth(ownerToken));

    expect(res.status).toBe(200);
    expect(res.body.data.application).toMatchObject({ id, status: 'INTERVIEW' });
    expect(res.body.data.application.statusEvents).toEqual([
      { id: expect.any(String), fromStatus: null, toStatus: 'APPLIED', createdAt: expect.any(String) },
      { id: expect.any(String), fromStatus: 'APPLIED', toStatus: 'OA', createdAt: expect.any(String) },
      { id: expect.any(String), fromStatus: 'OA', toStatus: 'INTERVIEW', createdAt: expect.any(String) },
    ]);
  });

  it('returns 400 for an id that is not a UUID', async () => {
    const res = await request(app).get(`${BASE}/not-a-uuid`).set(auth(ownerToken));

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'params.id', message: expect.any(String) }]);
  });

  it('returns 401 without a token', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).get(`${BASE}/${id}`);

    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's application", async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).get(`${BASE}/${id}`).set(auth(otherToken));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 404 for an id that does not exist', async () => {
    const res = await request(app).get(`${BASE}/${MISSING_ID}`).set(auth(ownerToken));

    expect(res.status).toBe(404);
  });
});

describe('PATCH /applications/:id', () => {
  it('updates only the given fields and can clear optional ones', async () => {
    const { id } = await createApplication(ownerToken, { ...newApplication, notes: 'old' });

    const res = await request(app)
      .patch(`${BASE}/${id}`)
      .set(auth(ownerToken))
      .send({ role: 'Platform Engineer', notes: null });

    expect(res.status).toBe(200);
    expect(res.body.data.application).toMatchObject({
      id,
      company: 'Acme',
      role: 'Platform Engineer',
      notes: null,
    });
  });

  it('records a history event when the status changes', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app)
      .patch(`${BASE}/${id}`)
      .set(auth(ownerToken))
      .send({ status: 'REJECTED' });

    expect(res.status).toBe(200);
    expect(res.body.data.application.status).toBe('REJECTED');
    const latest = await prisma.statusEvent.findFirst({
      where: { applicationId: id },
      orderBy: { createdAt: 'desc' },
    });
    expect(latest).toMatchObject({ fromStatus: 'APPLIED', toStatus: 'REJECTED' });
  });

  it('records no event when the status is unchanged or not given', async () => {
    const { id } = await createApplication(ownerToken);

    await request(app).patch(`${BASE}/${id}`).set(auth(ownerToken)).send({ status: 'APPLIED' });
    await request(app).patch(`${BASE}/${id}`).set(auth(ownerToken)).send({ notes: 'hi' });

    expect(await countEvents(id)).toBe(1);
  });

  it('returns 400 for an empty body', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).patch(`${BASE}/${id}`).set(auth(ownerToken)).send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when trying to clear a required field', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app)
      .patch(`${BASE}/${id}`)
      .set(auth(ownerToken))
      .send({ company: null, appliedAt: null });

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((detail: { field: string }) => detail.field);
    expect(fields).toEqual(['company', 'appliedAt']);
  });

  it('returns 401 without a token', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).patch(`${BASE}/${id}`).send({ status: 'OA' });

    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's application and changes nothing", async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app)
      .patch(`${BASE}/${id}`)
      .set(auth(otherToken))
      .send({ status: 'OFFER' });

    expect(res.status).toBe(404);
    const unchanged = await prisma.application.findUniqueOrThrow({ where: { id } });
    expect(unchanged.status).toBe('APPLIED');
    expect(await countEvents(id)).toBe(1);
  });
});

describe('DELETE /applications/:id', () => {
  it('deletes the application and its history', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).delete(`${BASE}/${id}`).set(auth(ownerToken));

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await prisma.application.count({ where: { id } })).toBe(0);
    expect(await countEvents(id)).toBe(0);
  });

  it('returns 400 for an id that is not a UUID', async () => {
    const res = await request(app).delete(`${BASE}/not-a-uuid`).set(auth(ownerToken));

    expect(res.status).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).delete(`${BASE}/${id}`);

    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's application and keeps it", async () => {
    const { id } = await createApplication(ownerToken);

    const res = await request(app).delete(`${BASE}/${id}`).set(auth(otherToken));

    expect(res.status).toBe(404);
    expect(await prisma.application.count({ where: { id } })).toBe(1);
  });
});
