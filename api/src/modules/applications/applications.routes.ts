import { Router } from 'express';
import { userRateLimit } from '../../middleware/rateLimit';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { analysisRouter } from '../analysis/analysis.routes';
import { remindersRouter } from '../reminders/reminders.routes';
import * as applicationsController from './applications.controller';
import {
  applicationIdParamsSchema,
  createApplicationSchema,
  listApplicationsQuerySchema,
  updateApplicationSchema,
} from './applications.schemas';

export const applicationsRouter = Router();

// Every route here works on the caller's own data.
applicationsRouter.use(requireAuth);
// After requireAuth, because the limit is per user.
applicationsRouter.use(userRateLimit);

applicationsRouter.post(
  '/',
  validate({ body: createApplicationSchema }),
  applicationsController.create,
);
applicationsRouter.get(
  '/',
  validate({ query: listApplicationsQuerySchema }),
  applicationsController.list,
);
applicationsRouter.get(
  '/:id',
  validate({ params: applicationIdParamsSchema }),
  applicationsController.getById,
);
applicationsRouter.patch(
  '/:id',
  validate({ params: applicationIdParamsSchema, body: updateApplicationSchema }),
  applicationsController.update,
);
applicationsRouter.delete(
  '/:id',
  validate({ params: applicationIdParamsSchema }),
  applicationsController.remove,
);
applicationsRouter.use('/:id/reminders', remindersRouter);
applicationsRouter.use('/:id/analysis', analysisRouter);
