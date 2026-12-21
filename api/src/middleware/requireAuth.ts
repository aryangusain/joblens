import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../errors';
import { verifyAccessToken } from '../modules/auth/auth.tokens';

declare global {
  // Express only allows adding fields to Request through this namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Only set on routes that use requireAuth; don't read it anywhere else.
      userId: string;
    }
  }
}

// Expects "Authorization: Bearer <token>". The scheme is case-insensitive (RFC 9110).
const BEARER_PATTERN = /^Bearer (\S+)$/i;

// Trusts the token's signature and doesn't query the database, so a token stays
// valid until it expires even if the user logs out.
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = req.headers.authorization?.match(BEARER_PATTERN)?.[1];
  if (!token) {
    throw new UnauthorizedError();
  }

  req.userId = verifyAccessToken(token);
  next();
}
