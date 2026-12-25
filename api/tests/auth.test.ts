import request, { type Response } from 'supertest';
import { createApp } from '../src/app';
import { createGoogleLogin, verifyGoogleLogin } from '../src/lib/googleAuth';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { hashRefreshToken, signAccessToken } from '../src/modules/auth/auth.tokens';
import { resetDatabase } from './resetDatabase';
import { resetRateLimits } from './resetRateLimits';

jest.mock('../src/lib/googleAuth');

const app = createApp();
const WEB_ORIGIN = 'http://localhost:5173';
const GOOGLE_URL = 'https://accounts.google.com/o/oauth2/v2/auth?state=test-state';
const account = { googleId: 'google-ada', email: 'ada@example.com' };
const createLoginMock = jest.mocked(createGoogleLogin);
const verifyLoginMock = jest.mocked(verifyGoogleLogin);

function post(path: string) {
  return request(app).post(`/api/v1/auth/${path}`);
}

function refreshWith(cookie: string) {
  return post('refresh').set('Cookie', cookie);
}

function getMe(accessToken: string) {
  return request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
}

function startLogin(query: Record<string, string> = {}) {
  return request(app).get('/api/v1/auth/google').query(query);
}

function callback(flowCookie: string, query: Record<string, string> = {}) {
  return request(app)
    .get('/api/v1/auth/google/callback')
    .query({ state: 'test-state', code: 'test-code', ...query })
    .set('Cookie', flowCookie);
}

function setCookieHeader(res: Response, name: string): string {
  const headers = (res.get('Set-Cookie') ?? []) as string[];
  return headers.find((header) => header.startsWith(`${name}=`)) ?? '';
}

// The "name=value" part, which is what a browser sends back.
function cookie(res: Response, name = 'refreshToken'): string {
  return setCookieHeader(res, name).split(';')[0] ?? '';
}

// Goes through the whole login, as a browser would.
async function login(returnTo = '/applications'): Promise<Response> {
  const start = await startLogin({ returnTo });
  return callback(cookie(start, 'googleFlow'));
}

beforeEach(async () => {
  await resetDatabase();
  await resetRateLimits();
  createLoginMock.mockResolvedValue({
    url: GOOGLE_URL,
    state: 'test-state',
    codeVerifier: 'test-verifier',
  });
  verifyLoginMock.mockResolvedValue(account);
});
afterEach(() => jest.resetAllMocks());
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});

describe('GET /auth/google', () => {
  it('sends the user to Google and remembers the login in a protected cookie', async () => {
    const res = await startLogin({ returnTo: '/applications?status=OA' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(GOOGLE_URL);
    const header = setCookieHeader(res, 'googleFlow');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Lax');
    expect(header).toContain('Path=/api/v1/auth/google');
    expect(header).toContain('Max-Age=600');
  });
});

describe('GET /auth/google/callback', () => {
  it('creates the user, starts a session and returns to the requested page', async () => {
    const res = await login('/applications?status=OA');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`${WEB_ORIGIN}/applications?status=OA`);
    expect(verifyLoginMock).toHaveBeenCalledWith('test-code', 'test-verifier');
    expect(await prisma.user.findMany()).toEqual([expect.objectContaining(account)]);
    expect((await refreshWith(cookie(res))).status).toBe(200);
  });

  it('sets a protected refresh cookie and clears the login cookie', async () => {
    const res = await login();

    const header = setCookieHeader(res, 'refreshToken');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Strict');
    expect(header).toContain('Path=/api/v1/auth;');
    expect(header).toContain(`Max-Age=${7 * 24 * 60 * 60}`);
    expect(setCookieHeader(res, 'googleFlow')).toContain('Expires=Thu, 01 Jan 1970');
  });

  it('stores only a hash of the refresh token', async () => {
    const res = await login();

    const refreshToken = cookie(res).replace('refreshToken=', '');
    const stored = await prisma.refreshToken.findMany();
    expect(stored.map((token) => token.tokenHash)).toEqual([hashRefreshToken(refreshToken)]);
  });

  it('signs the same user in again, saving a changed email', async () => {
    await login();
    const before = await prisma.user.findFirstOrThrow();
    verifyLoginMock.mockResolvedValue({ ...account, email: 'ada@new.example.com' });

    await login();

    const users = await prisma.user.findMany();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ id: before.id, email: 'ada@new.example.com' });
  });

  it.each(['https://evil.com', '//evil.com', '/\\evil.com', 'applications', ''])(
    'ignores a return page outside the app: %j',
    async (returnTo) => {
      const res = await login(returnTo);

      expect(res.headers.location).toBe(`${WEB_ORIGIN}/applications`);
    },
  );

  it('goes back to the login page when the user cancels', async () => {
    const start = await startLogin();

    const res = await request(app)
      .get('/api/v1/auth/google/callback')
      .query({ state: 'test-state', error: 'access_denied' })
      .set('Cookie', cookie(start, 'googleFlow'));

    await expectNoLogin(res, 'cancelled');
    expect(verifyLoginMock).not.toHaveBeenCalled();
  });

  it('rejects a state that does not match the cookie', async () => {
    const start = await startLogin();

    const res = await callback(cookie(start, 'googleFlow'), { state: 'other-state' });

    await expectNoLogin(res, 'failed');
    expect(verifyLoginMock).not.toHaveBeenCalled();
  });

  it.each([
    ['no login cookie', 'other=1'],
    ['a malformed login cookie', 'googleFlow=nonsense'],
  ])('rejects a request with %s', async (_case, cookieHeader) => {
    const res = await callback(cookieHeader);

    await expectNoLogin(res, 'failed');
    expect(verifyLoginMock).not.toHaveBeenCalled();
  });

  it('goes back to the login page when Google rejects the code', async () => {
    verifyLoginMock.mockRejectedValue(new Error('Google login failed: invalid_grant'));

    await expectNoLogin(await login(), 'failed');
  });
});

async function expectNoLogin(res: Response, error: string): Promise<void> {
  expect(res.status).toBe(302);
  expect(res.headers.location).toBe(`${WEB_ORIGIN}/login?error=${error}`);
  expect(setCookieHeader(res, 'refreshToken')).toBe('');
  expect(await prisma.user.count()).toBe(0);
}

describe('POST /auth/refresh', () => {
  it('returns a new access token and replaces the refresh token', async () => {
    const session = await login();

    const res = await refreshWith(cookie(session));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      // Exact match, so a leaked Google id or refresh token would fail the test.
      data: {
        user: { id: expect.any(String), email: account.email, createdAt: expect.any(String) },
        accessToken: expect.any(String),
      },
    });
    expect((await getMe(res.body.data.accessToken)).status).toBe(200);
    expect(cookie(res)).not.toBe(cookie(session));
    expect((await refreshWith(cookie(res))).status).toBe(200);
  });

  it('revokes that login, but not others, when a token is reused', async () => {
    const stolen = await login();
    const otherDevice = await login();
    const rotated = await refreshWith(cookie(stolen));

    const reuse = await refreshWith(cookie(stolen));

    expect(reuse.status).toBe(401);
    expect((await refreshWith(cookie(rotated))).status).toBe(401);
    expect((await refreshWith(cookie(otherDevice))).status).toBe(200);
  });

  it('lets only one of two simultaneous requests succeed', async () => {
    const session = await login();

    const responses = await Promise.all([
      refreshWith(cookie(session)),
      refreshWith(cookie(session)),
    ]);

    expect(responses.map((res) => res.status).sort()).toEqual([200, 401]);
    // The loser counts as reuse, so the winner's new token is revoked too.
    expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('rejects an expired token', async () => {
    const session = await login();
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect((await refreshWith(cookie(session))).status).toBe(401);
  });

  it.each([
    ['an unknown token', 'refreshToken=unknown'],
    ['a cookie that parses to an object', `refreshToken=${encodeURIComponent('j:{"a":1}')}`],
  ])('rejects %s', async (_case, cookieHeader) => {
    const res = await refreshWith(cookieHeader);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a request with no cookie', async () => {
    expect((await post('refresh')).status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const session = await login();

    const res = await post('logout').set('Cookie', cookie(session));

    expect(res.status).toBe(204);
    const header = setCookieHeader(res, 'refreshToken');
    expect(header).toMatch(/^refreshToken=;/);
    expect(header).toContain('Path=/api/v1/auth');
    expect(header).toContain('Expires=Thu, 01 Jan 1970');
    expect((await refreshWith(cookie(session))).status).toBe(401);
  });

  it('succeeds with an unknown token or none', async () => {
    expect((await post('logout').set('Cookie', 'refreshToken=unknown')).status).toBe(204);
    expect((await post('logout')).status).toBe(204);
  });
});

describe('GET /auth/me', () => {
  it('returns the current user', async () => {
    const user = await prisma.user.create({ data: account });

    const res = await getMe(signAccessToken(user.id));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: { user: { id: user.id, email: user.email, createdAt: user.createdAt.toISOString() } },
    });
  });

  it('returns 401 without a token', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
  });

  it('returns 401 when the account no longer exists', async () => {
    const user = await prisma.user.create({
      data: { email: 'gone@example.com', googleId: 'google-gone' },
    });
    const accessToken = signAccessToken(user.id);
    await prisma.user.delete({ where: { id: user.id } });

    expect((await getMe(accessToken)).status).toBe(401);
  });
});
