import { z } from 'zod';

const MAX_NOTE_CHARACTERS = 500;

export const createReminderSchema = z.object({
  // ISO 8601 with a time zone, like appliedAt in applications.schemas.ts.
  remindAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .refine((date) => date.getTime() > Date.now(), { error: 'Must be in the future' }),
  note: z.string().trim().min(1).max(MAX_NOTE_CHARACTERS).optional(),
});

// :id is the application, as in the parent router.
export const applicationRemindersParamsSchema = z.object({ id: z.uuid() });

export const reminderParamsSchema = z.object({ id: z.uuid(), reminderId: z.uuid() });

export type CreateReminderInput = z.infer<typeof createReminderSchema>;
export type ApplicationRemindersParams = z.infer<typeof applicationRemindersParamsSchema>;
export type ReminderParams = z.infer<typeof reminderParamsSchema>;
