import { Router } from 'express';
import { sessionRateLimit } from '../../middleware/rateLimit';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import * as authController from './auth.controller';
import { googleLoginQuerySchema } from './auth.schemas';

export const authRouter = Router();

// Limited per IP, since most of these routes run before the user is known.
authRouter.use(sessionRateLimit);

// The browser opens these two as pages, so they answer with redirects, not JSON.
authRouter.get(
  '/google',
  validate({ query: googleLoginQuerySchema }),
  authController.startGoogleLogin,
);
authRouter.get('/google/callback', authController.finishGoogleLogin);
// These two use the refresh cookie, so they work after the access token expires.
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', authController.logout);
authRouter.get('/me', requireAuth, authController.me);
