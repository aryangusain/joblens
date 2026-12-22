import { z } from 'zod';
import { ApplicationStatus } from '../../generated/prisma/client';

const MAX_NAME_CHARACTERS = 200;
const MAX_NOTES_CHARACTERS = 5000;

const nameSchema = z.string().trim().min(1).max(MAX_NAME_CHARACTERS);
const statusSchema = z.enum(ApplicationStatus);
// Only ISO 8601 strings with a time zone, e.g. "2026-12-01T09:00:00Z". Not
// z.coerce.date(), which would also accept numbers and turn null into 1970.
const appliedAtSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));
const jobUrlSchema = z.url({ protocol: /^https?$/ });
const locationSchema = z.string().trim().min(1).max(MAX_NAME_CHARACTERS);
const notesSchema = z.string().max(MAX_NOTES_CHARACTERS);

export const createApplicationSchema = z.object({
  company: nameSchema,
  role: nameSchema,
  status: statusSchema.default(ApplicationStatus.APPLIED),
  // Left out means "now"; the database default fills it in.
  appliedAt: appliedAtSchema.optional(),
  jobUrl: jobUrlSchema.optional(),
  location: locationSchema.optional(),
  notes: notesSchema.optional(),
});

// Every field is optional. The optional text fields also accept null, which
// clears them; the required columns don't, so they can't be emptied.
export const updateApplicationSchema = z
  .object({
    company: nameSchema.optional(),
    role: nameSchema.optional(),
    status: statusSchema.optional(),
    appliedAt: appliedAtSchema.optional(),
    jobUrl: jobUrlSchema.nullable().optional(),
    location: locationSchema.nullable().optional(),
    notes: notesSchema.nullable().optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    error: 'Provide at least one field to update',
  });

export const applicationIdParamsSchema = z.object({ id: z.uuid() });

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type ApplicationIdParams = z.infer<typeof applicationIdParamsSchema>;
