import express from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../src/config/env';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestId } from '../src/middleware/requestId';
import { requireAuth } from '../src/middleware/requireAuth';
import { signAccessToken } from '../src/modules/auth/auth.tokens';

const USER_ID = 'a-user-id';
const OTHER_SECRET = 'another-secret-that-is-32-characters-long';

// A tiny app whose only route returns the authenticated user's id.
const app = express();
app.use(requestId);
app.get('/', requireAuth, (req, res) => {
  res.json({ userId: req.userId });
});
app.use(errorHandler);

// Signs a token that differs from a real one only in the given ways.
function bearer(options: SignOptions, secret = env.JWT_SECRET): string {
  return `Bearer ${jwt.sign({}, secret, { subject: USER_ID, expiresIn: 60, ...options })}`;
}

describe('requireAuth', () => {
  it('sets req.userId from a valid token', async () => {
    const res = await request(app)
      .get('/')
      .set('Authorization', `Bearer ${signAccessToken(USER_ID)}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: USER_ID });
  });

  it('issues tokens that last 15 minutes', () => {
    const { iat, exp } = jwt.decode(signAccessToken(USER_ID)) as { iat: number; exp: number };

    expect(exp - iat).toBe(15 * 60);
  });

  it('rejects a request with no Authorization header', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it.each([
    ['another scheme', `Basic ${signAccessToken(USER_ID)}`],
    ['a missing token', 'Bearer'],
    ['a malformed token', 'Bearer not-a-jwt'],
    ['an expired token', bearer({ expiresIn: -1 })],
    ['a token signed with another secret', bearer({}, OTHER_SECRET)],
    ['a token using another algorithm', bearer({ algorithm: 'HS384' })],
    ['an unsigned token', bearer({ algorithm: 'none' }, '')],
    ['a token with no subject', `Bearer ${jwt.sign({}, env.JWT_SECRET)}`],
  ])('rejects %s', async (_case, authorization) => {
    const res = await request(app).get('/').set('Authorization', authorization);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
