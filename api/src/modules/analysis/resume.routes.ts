import { Router } from 'express';
import { userRateLimit } from '../../middleware/rateLimit';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import * as resumeController from './resume.controller';
import { putResumeSchema } from './resume.schemas';

// The caller's own resume, so there's no id in the path.
export const resumeRouter = Router();

resumeRouter.use(requireAuth);
// After requireAuth, because the limit is per user.
resumeRouter.use(userRateLimit);

resumeRouter.get('/', resumeController.get);
resumeRouter.put('/', validate({ body: putResumeSchema }), resumeController.put);
