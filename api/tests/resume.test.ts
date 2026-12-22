import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';
import { resetRateLimits } from './resetRateLimits';

const app = createApp();
const RESUME_PATH = '/api/v1/resume';

let userId: string;
let token: string;

function auth() {
  return { Authorization: `Bearer ${token}` };
}

beforeEach(async () => {
  await resetDatabase();
  await resetRateLimits();
  const user = await prisma.user.create({
    data: { email: 'ada@example.com', passwordHash: 'fake-hash' },
  });
  userId = user.id;
  token = signAccessToken(user.id);
});
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

describe('PUT /resume', () => {
  it('saves the trimmed resume and replaces an earlier one', async () => {
    await request(app).put(RESUME_PATH).set(auth()).send({ resumeText: 'First version' });

    const res = await request(app)
      .put(RESUME_PATH)
      .set(auth())
      .send({ resumeText: '  TypeScript, Postgres  ' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ resume: { resumeText: 'TypeScript, Postgres' } });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.resumeText).toBe('TypeScript, Postgres');
  });

  it.each([
    ['missing', {}],
    ['blank', { resumeText: '   ' }],
    ['too long', { resumeText: 'x'.repeat(20_001) }],
  ])('rejects a resume that is %s', async (_case, body) => {
    const res = await request(app).put(RESUME_PATH).set(auth()).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'resumeText' })]);
  });

  it('requires a token', async () => {
    const res = await request(app).put(RESUME_PATH).send({ resumeText: 'Hi' });

    expect(res.status).toBe(401);
  });
});

describe('GET /resume', () => {
  it('returns the saved resume', async () => {
    await prisma.user.update({ where: { id: userId }, data: { resumeText: 'My resume' } });

    const res = await request(app).get(RESUME_PATH).set(auth());

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ resume: { resumeText: 'My resume' } });
  });

  it('returns 404 before a resume is saved', async () => {
    const res = await request(app).get(RESUME_PATH).set(auth());

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Resume not found' });
  });

  it("never returns another user's resume", async () => {
    await prisma.user.create({
      data: { email: 'other@example.com', passwordHash: 'fake-hash', resumeText: 'Secret' },
    });

    const res = await request(app).get(RESUME_PATH).set(auth());

    expect(res.status).toBe(404);
  });

  it('requires a token', async () => {
    const res = await request(app).get(RESUME_PATH);

    expect(res.status).toBe(401);
  });
});
