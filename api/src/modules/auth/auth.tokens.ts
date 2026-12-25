import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../errors';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_BYTES = 32;

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

// Returns the user id, or throws UnauthorizedError if the token can't be trusted.
export function verifyAccessToken(token: string): string {
  const userId = readSubject(token);
  if (!userId) {
    throw new UnauthorizedError('Invalid or expired access token');
  }
  return userId;
}

function readSubject(token: string): string | undefined {
  try {
    // Pinning the algorithm stops a token from choosing how it gets verified.
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    return typeof payload === 'string' ? undefined : payload.sub;
  } catch {
    // Expired, tampered with or malformed: the caller treats them all the same.
    return undefined;
  }
}

export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
}

// A fast hash is enough because the token is random and can't be guessed, unlike
// a password. The hash is also deterministic, so a token can be looked up by its hash.
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
