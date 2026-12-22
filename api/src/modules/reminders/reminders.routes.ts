import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as remindersController from './reminders.controller';
import {
  applicationRemindersParamsSchema,
  createReminderSchema,
  reminderParamsSchema,
} from './reminders.schemas';

// Mounted at /applications/:id/reminders, after requireAuth and userRateLimit.
// mergeParams makes the parent's :id visible here.
export const remindersRouter = Router({ mergeParams: true });

remindersRouter.post(
  '/',
  validate({ params: applicationRemindersParamsSchema, body: createReminderSchema }),
  remindersController.create,
);
remindersRouter.get(
  '/',
  validate({ params: applicationRemindersParamsSchema }),
  remindersController.list,
);
remindersRouter.delete(
  '/:reminderId',
  validate({ params: reminderParamsSchema }),
  remindersController.remove,
);
