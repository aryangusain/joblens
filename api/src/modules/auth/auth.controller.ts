import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../errors';
import { createGoogleLogin, verifyGoogleLogin } from '../../lib/googleAuth';
import {
  googleCallbackQuerySchema,
  googleFlowSchema,
  type GoogleFlow,
  type GoogleLoginQuery,
} from './auth.schemas';
import * as authService from './auth.service';

const REFRESH_COOKIE = 'refreshToken';
const GOOGLE_FLOW_COOKIE = 'googleFlow';
const GOOGLE_FLOW_TTL_MS = 10 * 60 * 1000;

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

// Short-lived, and only sent to the two Google routes.
const googleFlowCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  // Not strict: the browser wouldn't send a strict cookie when Google redirects
  // the user back to us, because that navigation starts on another site.
  sameSite: 'lax',
  path: '/api/v1/auth/google',
};

export async function startGoogleLogin(_req: Request, res: Response): Promise<void> {
  const { returnTo } = res.locals.query as GoogleLoginQuery;
  const { url, state, codeVerifier } = await createGoogleLogin();

  const flow: GoogleFlow = { state, codeVerifier, returnTo };
  // Express stores an object as JSON, and cookie-parser turns it back.
  res.cookie(GOOGLE_FLOW_COOKIE, flow, {
    ...googleFlowCookieOptions,
    maxAge: GOOGLE_FLOW_TTL_MS,
  });
  res.redirect(url);
}

export async function finishGoogleLogin(req: Request, res: Response): Promise<void> {
  // Whatever happens next, this login can't be completed a second time.
  res.clearCookie(GOOGLE_FLOW_COOKIE, googleFlowCookieOptions);

  const flow = googleFlowSchema.safeParse(req.cookies[GOOGLE_FLOW_COOKIE]);
  const query = googleCallbackQuerySchema.safeParse(req.query);
  // Without the state check, an attacker could get someone to open a callback
  // link and be signed in to the attacker's account.
  if (!flow.success || !query.success || query.data.state !== flow.data.state) {
    redirectToLogin(res, 'failed');
    return;
  }
  if (query.data.error === 'access_denied') {
    redirectToLogin(res, 'cancelled');
    return;
  }
  if (!query.data.code) {
    redirectToLogin(res, 'failed');
    return;
  }

  try {
    const account = await verifyGoogleLogin(query.data.code, flow.data.codeVerifier);
    setRefreshCookie(res, await authService.loginWithGoogle(account));
  } catch (error) {
    // Not left to the error middleware, which would show the user JSON.
    req.log.error({ err: error }, 'google login failed');
    redirectToLogin(res, 'failed');
    return;
  }
  // The page swaps the refresh cookie for an access token when it loads, so no
  // token ever goes in a URL.
  res.redirect(new URL(flow.data.returnTo, env.WEB_ORIGIN).href);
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

function redirectToLogin(res: Response, error: 'cancelled' | 'failed'): void {
  res.redirect(`${env.WEB_ORIGIN}/login?error=${error}`);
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
