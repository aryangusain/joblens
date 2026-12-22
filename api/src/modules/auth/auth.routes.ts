import { Router } from 'express';
import { authRateLimit } from '../../middleware/rateLimit';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import * as authController from './auth.controller';
import { loginSchema, signupSchema } from './auth.schemas';

export const authRouter = Router();

// Per IP, since most of these routes run before the user is known.
authRouter.use(authRateLimit);

authRouter.post('/signup', validate({ body: signupSchema }), authController.signup);
authRouter.post('/login', validate({ body: loginSchema }), authController.login);
// These two use the refresh cookie, so they work after the access token expires.
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', authController.logout);
authRouter.get('/me', requireAuth, authController.me);
