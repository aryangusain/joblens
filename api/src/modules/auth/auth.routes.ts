import { Router } from 'express';
import { authRateLimit, sessionRateLimit } from '../../middleware/rateLimit';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import * as authController from './auth.controller';
import { loginSchema, signupSchema } from './auth.schemas';

export const authRouter = Router();

// Both limits are per IP, since most of these routes run before the user is known.
authRouter.post('/signup', authRateLimit, validate({ body: signupSchema }), authController.signup);
authRouter.post('/login', authRateLimit, validate({ body: loginSchema }), authController.login);
// These two use the refresh cookie, so they work after the access token expires.
authRouter.post('/refresh', sessionRateLimit, authController.refresh);
authRouter.post('/logout', sessionRateLimit, authController.logout);
authRouter.get('/me', sessionRateLimit, requireAuth, authController.me);
