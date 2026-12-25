import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';
import { resetRateLimits } from './resetRateLimits';

const app = createApp();
const BASE = '/api/v1/applications';
// A valid UUID that no application has.
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

const newApplication = { company: 'Acme', role: 'Backend Engineer' };

let ownerToken: string;
let otherToken: string;

async function createUserToken(email: string): Promise<string> {
  const user = await prisma.user.create({ data: { email, googleId: `google-${email}` } });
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
  await resetRateLimits();
  ownerToken = await createUserToken('owner@example.com');
  otherToken = await createUserToken('other@example.com');
});
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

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

describe('GET /applications', () => {
  type ListedApplication = { id: string; company: string; role: string; status: string };

  function list(token: string, query: Record<string, string | number> = {}) {
    return request(app).get(BASE).query(query).set(auth(token));
  }

  function companies(res: request.Response): string[] {
    return res.body.data.applications.map((application: ListedApplication) => application.company);
  }

  // appliedAt is given explicitly so the expected order doesn't depend on timing.
  function appliedOn(day: number): string {
    return `2026-12-${String(day).padStart(2, '0')}T09:00:00.000Z`;
  }

  it("returns only the caller's applications, newest first, without history", async () => {
    await createApplication(ownerToken, { company: 'Older', role: 'Dev', appliedAt: appliedOn(1) });
    await createApplication(ownerToken, { company: 'Newer', role: 'Dev', appliedAt: appliedOn(2) });
    await createApplication(otherToken, { company: 'Not mine', role: 'Dev' });

    const res = await list(ownerToken);

    expect(res.status).toBe(200);
    expect(companies(res)).toEqual(['Newer', 'Older']);
    expect(res.body.meta).toEqual({ nextCursor: null });
    expect(res.body.data.applications[0]).not.toHaveProperty('statusEvents');
    expect(res.body.data.applications[0]).not.toHaveProperty('userId');
  });

  it('returns an empty page when there are no applications', async () => {
    const res = await list(ownerToken);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { applications: [] }, meta: { nextCursor: null } });
  });

  it('pages through every application once, with no duplicates or gaps', async () => {
    for (let day = 1; day <= 5; day++) {
      await createApplication(ownerToken, { company: `Day ${day}`, role: 'Dev', appliedAt: appliedOn(day) });
    }

    const first = await list(ownerToken, { limit: 2 });
    const second = await list(ownerToken, { limit: 2, cursor: first.body.meta.nextCursor });
    const third = await list(ownerToken, { limit: 2, cursor: second.body.meta.nextCursor });

    expect(companies(first)).toEqual(['Day 5', 'Day 4']);
    expect(companies(second)).toEqual(['Day 3', 'Day 2']);
    expect(companies(third)).toEqual(['Day 1']);
    expect(third.body.meta.nextCursor).toBeNull();
  });

  it('orders applications with the same appliedAt by id, across pages', async () => {
    const sameTime = { role: 'Dev', appliedAt: appliedOn(1) };
    const created = [];
    for (const company of ['A', 'B', 'C']) {
      created.push(await createApplication(ownerToken, { ...sameTime, company }));
    }
    const expectedIds = created.map((application) => application.id).sort().reverse();

    const first = await list(ownerToken, { limit: 2 });
    const second = await list(ownerToken, { limit: 2, cursor: first.body.meta.nextCursor });

    const ids = [...first.body.data.applications, ...second.body.data.applications].map(
      (application: ListedApplication) => application.id,
    );
    expect(ids).toEqual(expectedIds);
  });

  it('defaults to 20 per page', async () => {
    for (let index = 0; index < 21; index++) {
      await createApplication(ownerToken, { company: `Co ${index}`, role: 'Dev' });
    }

    const res = await list(ownerToken);

    expect(res.body.data.applications).toHaveLength(20);
    expect(res.body.meta.nextCursor).toEqual(expect.any(String));
  });

  it('filters by status', async () => {
    await createApplication(ownerToken, { company: 'Applied Co', role: 'Dev' });
    await createApplication(ownerToken, { company: 'Offer Co', role: 'Dev', status: 'OFFER' });

    const res = await list(ownerToken, { status: 'OFFER' });

    expect(companies(res)).toEqual(['Offer Co']);
  });

  it('searches company and role, ignoring case', async () => {
    await createApplication(ownerToken, { company: 'Acme Corp', role: 'Dev', appliedAt: appliedOn(1) });
    await createApplication(ownerToken, { company: 'Globex', role: 'ACME Liaison', appliedAt: appliedOn(2) });
    await createApplication(ownerToken, { company: 'Initech', role: 'Dev', appliedAt: appliedOn(3) });

    const res = await list(ownerToken, { q: 'acme' });

    expect(companies(res)).toEqual(['Globex', 'Acme Corp']);
  });

  it('combines search with the status filter', async () => {
    await createApplication(ownerToken, { company: 'Acme', role: 'Dev' });
    await createApplication(ownerToken, { company: 'Acme', role: 'SRE', status: 'OA' });
    await createApplication(ownerToken, { company: 'Globex', role: 'Dev', status: 'OA' });

    const res = await list(ownerToken, { q: 'acme', status: 'OA' });

    expect(res.body.data.applications).toEqual([
      expect.objectContaining({ company: 'Acme', role: 'SRE', status: 'OA' }),
    ]);
  });

  it('treats %, _ and \\ in the search as plain characters', async () => {
    await createApplication(ownerToken, { company: '100% Remote', role: 'Dev' });
    await createApplication(ownerToken, { company: 'Acme', role: 'Dev' });

    expect(companies(await list(ownerToken, { q: '%' }))).toEqual(['100% Remote']);
    expect(companies(await list(ownerToken, { q: '_' }))).toEqual([]);
    expect(companies(await list(ownerToken, { q: '\\' }))).toEqual([]);
  });

  it.each([
    ['limit', '0'],
    ['limit', '101'],
    ['limit', 'abc'],
    ['status', 'HIRED'],
    ['cursor', 'not-a-cursor'],
    ['cursor', Buffer.from(JSON.stringify({ appliedAt: 'x', id: 'y' })).toString('base64url')],
  ])('returns 400 for %s=%s', async (field, value) => {
    const res = await list(ownerToken, { [field]: value });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { field: `query.${field}`, message: expect.any(String) },
    ]);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(BASE);

    expect(res.status).toBe(401);
  });

  it("never returns another user's applications, even when they match the search", async () => {
    await createApplication(otherToken, { company: 'Acme', role: 'Dev', status: 'OA' });

    const res = await list(ownerToken, { q: 'acme', status: 'OA' });

    expect(res.status).toBe(200);
    expect(res.body.data.applications).toEqual([]);
  });
});
