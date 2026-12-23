import { randomUUID } from 'node:crypto';
import { RateLimiterRedis } from 'rate-limiter-flexible';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetRateLimits } from './resetRateLimits';

const app = createApp();
// No user exists, so each login is a 401. Failed logins must count too, or the
// limit wouldn't slow down password guessing.
const badLogin = { email: 'nobody@example.com', password: 'wrong-password' };

function login(target = app) {
  return request(target).post('/api/v1/auth/login').send(badLogin);
}

// No cookie, so it is a 401, which still counts against the limit.
function refresh() {
  return request(app).post('/api/v1/auth/refresh');
}

function listApplications(userId: string) {
  return request(app)
    .get('/api/v1/applications')
    .set('Authorization', `Bearer ${signAccessToken(userId)}`);
}

async function sendSequentially(count: number, send: () => request.Test): Promise<void> {
  for (let i = 0; i < count; i++) {
    const res = await send();
    expect(res.status).not.toBe(429);
  }
}

beforeEach(resetRateLimits);
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

describe('auth rate limit', () => {
  it('rejects the 6th request in a minute from one IP', async () => {
    await sendSequentially(5, () => login());

    const res = await login();

    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
    });
    const retryAfter = Number(res.headers['retry-after']);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
  });

  it('counts each client IP separately behind a trusted proxy', async () => {
    const proxiedApp = createApp();
    proxiedApp.set('trust proxy', 1);
    const fromIp = (ip: string) => login(proxiedApp).set('X-Forwarded-For', ip);

    await sendSequentially(5, () => fromIp('203.0.113.1'));
    expect((await fromIp('203.0.113.1')).status).toBe(429);

    expect((await fromIp('203.0.113.2')).status).toBe(401);
  });

  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    // Otherwise a client could send a new fake IP with every request.
    await sendSequentially(5, () => login().set('X-Forwarded-For', randomIp()));

    const res = await login().set('X-Forwarded-For', randomIp());

    expect(res.status).toBe(429);
  });
});

describe('session rate limit', () => {
  it('is separate from the login limit', async () => {
    await sendSequentially(5, () => login());
    expect((await login()).status).toBe(429);

    expect((await refresh()).status).toBe(401);
  });

  it('rejects the 31st request in a minute from one IP', async () => {
    await sendSequentially(30, refresh);

    expect((await refresh()).status).toBe(429);
  });
});

describe('per-user rate limit', () => {
  it('rejects the 101st request in a minute from one user, but not other users', async () => {
    const userId = randomUUID();
    await sendSequentially(100, () => listApplications(userId));

    expect((await listApplications(userId)).status).toBe(429);
    expect((await listApplications(randomUUID())).status).toBe(200);
  });
});

describe('when Redis fails', () => {
  it('lets the request through', async () => {
    jest
      .spyOn(RateLimiterRedis.prototype, 'consume')
      .mockRejectedValueOnce(new Error('Redis connection lost'));

    const res = await login();

    // 401 from the login itself, not 429 or 500 from the limiter.
    expect(res.status).toBe(401);
  });
});

function randomIp(): string {
  return `198.51.100.${Math.floor(Math.random() * 254) + 1}`;
}
