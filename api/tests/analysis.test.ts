import request from 'supertest';
import { createApp } from '../src/app';
import { enqueueAnalysis } from '../src/jobs/analysisQueue';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';
import { resetRateLimits } from './resetRateLimits';

// Replaces the queue, so no job reaches Redis and the test can check what was queued.
jest.mock('../src/jobs/analysisQueue');
const enqueueMock = jest.mocked(enqueueAnalysis);

const app = createApp();
// A valid UUID that nothing has.
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const JOB_DESCRIPTION = 'We need a backend engineer with Node.js and Postgres.';
const RESULT = {
  matchScore: 80,
  summary: 'Strong fit.',
  matchingSkills: ['Node.js'],
  missingSkills: [],
  suggestions: [],
};

let ownerId: string;
let ownerToken: string;
let otherToken: string;
let applicationId: string;

function analysisPath(id = applicationId): string {
  return `/api/v1/applications/${id}/analysis`;
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createUserWithApplication(email: string, resumeText: string | null) {
  const user = await prisma.user.create({
    data: { email, googleId: `google-${email}`, resumeText },
  });
  const application = await prisma.application.create({
    data: { userId: user.id, company: 'Acme', role: 'Backend Engineer' },
  });
  return { userId: user.id, token: signAccessToken(user.id), applicationId: application.id };
}

function postAnalysis(body: object = { jobDescription: JOB_DESCRIPTION }, id = applicationId) {
  return request(app).post(analysisPath(id)).set(auth(ownerToken)).send(body);
}

beforeEach(async () => {
  await resetDatabase();
  await resetRateLimits();
  enqueueMock.mockReset();
  const owner = await createUserWithApplication('owner@example.com', 'Node.js, Postgres');
  ownerId = owner.userId;
  ownerToken = owner.token;
  applicationId = owner.applicationId;
  otherToken = (await createUserWithApplication('other@example.com', 'Other resume')).token;
});
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

describe('POST /applications/:id/analysis', () => {
  it('saves a pending analysis, queues it and returns 202', async () => {
    const res = await postAnalysis({ jobDescription: `  ${JOB_DESCRIPTION}  ` });

    expect(res.status).toBe(202);
    expect(res.headers.location).toBe(analysisPath());
    expect(res.body.data.analysis).toEqual({
      id: expect.any(String),
      status: 'PENDING',
      jobDescription: JOB_DESCRIPTION,
      result: null,
      failureReason: null,
      requestedAt: expect.any(String),
      completedAt: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(enqueueMock).toHaveBeenCalledWith(res.body.data.analysis.id);
    expect(await prisma.analysisRequest.count({ where: { userId: ownerId } })).toBe(1);
  });

  it('replaces a finished analysis when run again', async () => {
    const first = await postAnalysis();
    await prisma.jdAnalysis.update({
      where: { id: first.body.data.analysis.id },
      data: { status: 'FAILED', failureReason: 'LLM_ERROR' },
    });

    const res = await postAnalysis({ jobDescription: 'A different job' });

    expect(res.status).toBe(202);
    expect(res.body.data.analysis).toMatchObject({
      id: first.body.data.analysis.id,
      status: 'PENDING',
      jobDescription: 'A different job',
      failureReason: null,
    });
    expect(await prisma.jdAnalysis.count()).toBe(1);
    // Re-runs still count towards the daily limit.
    expect(await prisma.analysisRequest.count()).toBe(2);
  });

  it('reuses a finished result for the same input without queuing or counting it', async () => {
    const other = await prisma.application.create({
      data: { userId: ownerId, company: 'Globex', role: 'Engineer' },
    });
    const first = await postAnalysis(undefined, other.id);
    await prisma.jdAnalysis.update({
      where: { id: first.body.data.analysis.id },
      data: { status: 'COMPLETED', result: RESULT, completedAt: new Date() },
    });
    enqueueMock.mockClear();

    const res = await postAnalysis();

    expect(res.status).toBe(200);
    expect(res.body.data.analysis).toMatchObject({ status: 'COMPLETED', result: RESULT });
    expect(enqueueMock).not.toHaveBeenCalled();
    expect(await prisma.analysisRequest.count()).toBe(1);
  });

  it("doesn't reuse another user's result", async () => {
    const other = await prisma.user.findUniqueOrThrow({ where: { email: 'other@example.com' } });
    await prisma.user.update({
      where: { id: other.id },
      data: { resumeText: 'Node.js, Postgres' },
    });
    const otherApplication = await prisma.application.findFirstOrThrow({
      where: { userId: other.id },
    });
    await request(app)
      .post(analysisPath(otherApplication.id))
      .set(auth(otherToken))
      .send({ jobDescription: JOB_DESCRIPTION });
    await prisma.jdAnalysis.updateMany({ data: { status: 'COMPLETED', result: RESULT } });

    const res = await postAnalysis();

    expect(res.status).toBe(202);
  });

  it('returns 409 while an analysis is in progress', async () => {
    await postAnalysis();

    const res = await postAnalysis();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(enqueueMock).toHaveBeenCalledTimes(1);
  });

  it('allows a new request once a pending analysis is stale', async () => {
    await postAnalysis();
    await prisma.jdAnalysis.updateMany({
      data: { requestedAt: new Date(Date.now() - 10 * 60 * 1000) },
    });

    const res = await postAnalysis();

    expect(res.status).toBe(202);
  });

  it('returns 409 when the user has no resume', async () => {
    await prisma.user.update({ where: { id: ownerId }, data: { resumeText: null } });

    const res = await postAnalysis();

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Add your resume before running an analysis');
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it('returns 429 after 10 requests in 24 hours', async () => {
    await prisma.analysisRequest.createMany({
      data: Array.from({ length: 10 }, () => ({ userId: ownerId })),
    });

    const res = await postAnalysis();

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(enqueueMock).not.toHaveBeenCalled();
    expect(await prisma.jdAnalysis.count()).toBe(0);
  });

  it("doesn't count requests older than 24 hours", async () => {
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await prisma.analysisRequest.createMany({
      data: Array.from({ length: 10 }, () => ({ userId: ownerId, createdAt: old })),
    });

    const res = await postAnalysis();

    expect(res.status).toBe(202);
  });

  it.each([
    ['missing', {}],
    ['blank', { jobDescription: '   ' }],
    ['too long', { jobDescription: 'x'.repeat(20_001) }],
  ])('rejects a job description that is %s', async (_case, body) => {
    const res = await postAnalysis(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'jobDescription' })]);
  });

  it('rejects a malformed application id', async () => {
    const res = await postAnalysis(undefined, 'not-a-uuid');

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'params.id' })]);
  });

  it('requires a token', async () => {
    const res = await request(app).post(analysisPath()).send({ jobDescription: JOB_DESCRIPTION });

    expect(res.status).toBe(401);
  });

  it.each([
    ["another user's application", () => analysisPath()],
    ['a missing application', () => analysisPath(MISSING_ID)],
  ])('returns 404 for %s', async (_case, path) => {
    const res = await request(app)
      .post(path())
      .set(auth(otherToken))
      .send({ jobDescription: JOB_DESCRIPTION });

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Application not found' });
    expect(enqueueMock).not.toHaveBeenCalled();
  });
});

describe('GET /applications/:id/analysis', () => {
  it('returns the analysis', async () => {
    const posted = await postAnalysis();

    const res = await request(app).get(analysisPath()).set(auth(ownerToken));

    expect(res.status).toBe(200);
    expect(res.body.data.analysis).toEqual(posted.body.data.analysis);
  });

  it('returns 404 when the application has no analysis', async () => {
    const res = await request(app).get(analysisPath()).set(auth(ownerToken));

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Analysis not found' });
  });

  it('rejects a malformed application id', async () => {
    const res = await request(app).get(analysisPath('not-a-uuid')).set(auth(ownerToken));

    expect(res.status).toBe(400);
  });

  it('requires a token', async () => {
    const res = await request(app).get(analysisPath());

    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's analysis", async () => {
    await postAnalysis();

    const res = await request(app).get(analysisPath()).set(auth(otherToken));

    expect(res.status).toBe(404);
  });
});

describe('deleting an application', () => {
  it('deletes its analysis', async () => {
    await postAnalysis();

    await request(app).delete(`/api/v1/applications/${applicationId}`).set(auth(ownerToken));

    expect(await prisma.jdAnalysis.count()).toBe(0);
  });
});
