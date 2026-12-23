import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../errors';
import type { Credentials } from './auth.schemas';
import * as authService from './auth.service';

const REFRESH_COOKIE = 'refreshToken';

const refreshCookieOptions: CookieOptions = {
  // JavaScript can't read it, so an XSS bug can't steal it.
  httpOnly: true,
  // Local development runs over plain HTTP.
  secure: env.NODE_ENV === 'production',
  // Not sent on requests from other sites, which prevents CSRF.
  sameSite: 'strict',
  // Only the auth routes need it.
  path: '/api/v1/auth',
};

export async function signup(req: Request, res: Response): Promise<void> {
  const session = await authService.signup(req.body as Credentials);

  setRefreshCookie(res, session.refreshToken);
  res
    .status(201)
    .location('/api/v1/auth/me')
    .json({ data: { user: session.user, accessToken: session.accessToken } });
}

export async function login(req: Request, res: Response): Promise<void> {
  const session = await authService.login(req.body as Credentials);

  setRefreshCookie(res, session.refreshToken);
  res.json({ data: { user: session.user, accessToken: session.accessToken } });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const currentToken = readRefreshCookie(req);
  if (!currentToken) {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  const session = await authService.refresh(currentToken);

  setRefreshCookie(res, session.refreshToken);
  res.json({ data: { user: session.user, accessToken: session.accessToken } });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const currentToken = readRefreshCookie(req);
  if (currentToken) {
    await authService.logout(currentToken);
  }

  // Browsers only clear a cookie when its path matches the one it was set with.
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
  res.status(204).end();
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getCurrentUser(req.userId);
  res.json({ data: { user } });
}

function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...refreshCookieOptions,
    maxAge: authService.REFRESH_TOKEN_TTL_MS,
  });
}

// cookie-parser turns values starting with "j:" into objects, so check the type.
function readRefreshCookie(req: Request): string | undefined {
  const value: unknown = req.cookies[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
}
