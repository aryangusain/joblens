import bcrypt from 'bcrypt';
import request, { type Response } from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { hashRefreshToken, signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';
import { resetRateLimits } from './resetRateLimits';

const app = createApp();
const credentials = { email: 'ada@example.com', password: 'correct-horse' };

function post(path: string) {
  return request(app).post(`/api/v1/auth/${path}`);
}

function refreshWith(cookie: string) {
  return post('refresh').set('Cookie', cookie);
}

function getMe(accessToken: string) {
  return request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
}

function setCookieHeader(res: Response): string {
  return res.get('Set-Cookie')?.[0] ?? '';
}

// The "name=value" part, which is what a browser sends back.
function refreshCookie(res: Response): string {
  return setCookieHeader(res).split(';')[0] ?? '';
}

beforeEach(async () => {
  await resetDatabase();
  await resetRateLimits();
});
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

describe('POST /auth/signup', () => {
  it('creates the user and logs them in', async () => {
    const res = await post('signup').send(credentials);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe('/api/v1/auth/me');
    // Exact match, so a leaked password hash or refresh token would fail the test.
    expect(res.body).toEqual({
      data: {
        user: { id: expect.any(String), email: credentials.email, createdAt: expect.any(String) },
        accessToken: expect.any(String),
      },
    });
    expect((await getMe(res.body.data.accessToken)).status).toBe(200);
    expect((await refreshWith(refreshCookie(res))).status).toBe(200);
  });

  it('sets a protected refresh cookie', async () => {
    const res = await post('signup').send(credentials);

    const cookie = setCookieHeader(res);
    expect(cookie).toMatch(/^refreshToken=/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain(`Max-Age=${7 * 24 * 60 * 60}`);
  });

  it('stores hashes, not the password or refresh token', async () => {
    const res = await post('signup').send(credentials);

    const user = await prisma.user.findFirstOrThrow({ include: { refreshTokens: true } });
    expect(await bcrypt.compare(credentials.password, user.passwordHash)).toBe(true);
    expect(bcrypt.getRounds(user.passwordHash)).toBe(12);
    const refreshToken = refreshCookie(res).replace('refreshToken=', '');
    expect(user.refreshTokens.map((token) => token.tokenHash)).toEqual([
      hashRefreshToken(refreshToken),
    ]);
  });

  it('returns 409 when the email is taken, ignoring case and spaces', async () => {
    await post('signup').send(credentials);

    const res = await post('signup').send({ ...credentials, email: ' ADA@Example.com ' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it.each([
    ['email', { ...credentials, email: 'not-an-email' }],
    ['email', { password: credentials.password }],
    ['password', { ...credentials, password: 'short' }],
    // 19 emoji, but 76 bytes.
    ['password', { ...credentials, password: '🔑'.repeat(19) }],
  ])('returns 400 naming %s when it is invalid: %j', async (field, body) => {
    const res = await post('signup').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([{ field, message: expect.any(String) }]);
  });
});

describe('POST /auth/login', () => {
  it('logs in and returns the user with working tokens', async () => {
    const signup = await post('signup').send(credentials);

    const res = await post('login').send({ ...credentials, email: 'ADA@example.com' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: { user: signup.body.data.user, accessToken: expect.any(String) },
    });
    expect((await getMe(res.body.data.accessToken)).status).toBe(200);
    expect((await refreshWith(refreshCookie(res))).status).toBe(200);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await post('signup').send(credentials);

    const wrongPassword = await post('login').send({ ...credentials, password: 'wrong' });
    const unknownEmail = await post('login').send({ ...credentials, email: 'bob@example.com' });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' },
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('returns 400 when the password is missing', async () => {
    const res = await post('login').send({ email: credentials.email });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /auth/refresh', () => {
  it('returns a new access token and replaces the refresh token', async () => {
    const signup = await post('signup').send(credentials);

    const res = await refreshWith(refreshCookie(signup));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { accessToken: expect.any(String) } });
    expect((await getMe(res.body.data.accessToken)).status).toBe(200);
    expect(refreshCookie(res)).not.toBe(refreshCookie(signup));
    expect((await refreshWith(refreshCookie(res))).status).toBe(200);
  });

  it('revokes that login, but not others, when a token is reused', async () => {
    const stolen = await post('signup').send(credentials);
    const otherDevice = await post('login').send(credentials);
    const rotated = await refreshWith(refreshCookie(stolen));
    // This test needs more than the 5 auth requests a minute one IP is allowed.
    await resetRateLimits();

    const reuse = await refreshWith(refreshCookie(stolen));

    expect(reuse.status).toBe(401);
    expect((await refreshWith(refreshCookie(rotated))).status).toBe(401);
    expect((await refreshWith(refreshCookie(otherDevice))).status).toBe(200);
  });

  it('lets only one of two simultaneous requests succeed', async () => {
    const signup = await post('signup').send(credentials);

    const responses = await Promise.all([
      refreshWith(refreshCookie(signup)),
      refreshWith(refreshCookie(signup)),
    ]);

    expect(responses.map((res) => res.status).sort()).toEqual([200, 401]);
    // The loser counts as reuse, so the winner's new token is revoked too.
    expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('rejects an expired token', async () => {
    const signup = await post('signup').send(credentials);
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect((await refreshWith(refreshCookie(signup))).status).toBe(401);
  });

  it.each([
    ['an unknown token', 'refreshToken=unknown'],
    ['a cookie that parses to an object', `refreshToken=${encodeURIComponent('j:{"a":1}')}`],
  ])('rejects %s', async (_case, cookie) => {
    const res = await refreshWith(cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a request with no cookie', async () => {
    expect((await post('refresh')).status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const signup = await post('signup').send(credentials);

    const res = await post('logout').set('Cookie', refreshCookie(signup));

    expect(res.status).toBe(204);
    const cookie = setCookieHeader(res);
    expect(cookie).toMatch(/^refreshToken=;/);
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
    expect((await refreshWith(refreshCookie(signup))).status).toBe(401);
  });

  it('succeeds with an unknown token or none', async () => {
    expect((await post('logout').set('Cookie', 'refreshToken=unknown')).status).toBe(204);
    expect((await post('logout')).status).toBe(204);
  });
});

describe('GET /auth/me', () => {
  it('returns the current user', async () => {
    const signup = await post('signup').send(credentials);

    const res = await getMe(signup.body.data.accessToken);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { user: signup.body.data.user } });
  });

  it('returns 401 without a token', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
  });

  it('returns 401 when the account no longer exists', async () => {
    const user = await prisma.user.create({
      data: { email: 'gone@example.com', passwordHash: 'fake-hash' },
    });
    const accessToken = signAccessToken(user.id);
    await prisma.user.delete({ where: { id: user.id } });

    expect((await getMe(accessToken)).status).toBe(401);
  });
});
