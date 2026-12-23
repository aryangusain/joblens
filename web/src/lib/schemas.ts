import { z } from 'zod';
import { applicationStatuses } from '@/features/applications/applicationStatus';

// These mirror the API's schemas (api/src/modules/**/*.schemas.ts) and are kept
// in sync by hand. The API still checks everything; these give faster feedback.

export const MIN_PASSWORD_CHARACTERS = 8;
// bcrypt ignores everything after 72 bytes, so the API rejects longer ones.
const MAX_PASSWORD_BYTES = 72;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address' }));

export const signupSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(MIN_PASSWORD_CHARACTERS, {
      error: `Password must be at least ${MIN_PASSWORD_CHARACTERS} characters`,
    })
    .refine((password) => new TextEncoder().encode(password).length <= MAX_PASSWORD_BYTES, {
      error: 'Password is too long',
    }),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Enter your password' }),
});

export type Credentials = z.infer<typeof signupSchema>;

const MAX_NAME_CHARACTERS = 200;
const MAX_NOTES_CHARACTERS = 5000;

function shortText(label: string) {
  return z
    .string()
    .trim()
    .max(MAX_NAME_CHARACTERS, {
      error: `${label} must be at most ${MAX_NAME_CHARACTERS} characters`,
    });
}

// Holds what the inputs hold, so an empty optional field is ''. applicationBody.ts
// turns these values into request bodies.
export const applicationFormSchema = z.object({
  company: shortText('Company').min(1, { error: 'Enter the company' }),
  role: shortText('Role').min(1, { error: 'Enter the role' }),
  status: z.enum(applicationStatuses),
  appliedAt: z.iso.date({ error: 'Enter a valid date' }),
  jobUrl: z
    .string()
    .trim()
    .pipe(
      z.union([
        z.literal(''),
        z.url({ protocol: /^https?$/, error: 'Enter a full link, starting with https://' }),
      ]),
    ),
  location: shortText('Location'),
  notes: z.string().max(MAX_NOTES_CHARACTERS, {
    error: `Notes must be at most ${MAX_NOTES_CHARACTERS} characters`,
  }),
});

export type ApplicationFormValues = z.infer<typeof applicationFormSchema>;

// For the resume and the job description, which share a limit in the API.
const MAX_LONG_TEXT_CHARACTERS = 20_000;

function longText(label: string, emptyMessage: string) {
  return z
    .string()
    .trim()
    .min(1, { error: emptyMessage })
    .max(MAX_LONG_TEXT_CHARACTERS, {
      error: `${label} must be at most ${MAX_LONG_TEXT_CHARACTERS.toLocaleString()} characters`,
    });
}

export const resumeFormSchema = z.object({
  resumeText: longText('Resume', 'Paste your resume'),
});

export type ResumeFormValues = z.infer<typeof resumeFormSchema>;

export const analysisFormSchema = z.object({
  jobDescription: longText('Job description', 'Paste the job description'),
});

export type AnalysisFormValues = z.infer<typeof analysisFormSchema>;

const MAX_REMINDER_NOTE_CHARACTERS = 500;

export const reminderFormSchema = z.object({
  // "YYYY-MM-DDTHH:mm" from a datetime-local input, which Date reads as local time.
  remindAt: z
    .string()
    .min(1, { error: 'Choose a date and time' })
    .refine((value) => new Date(value).getTime() > Date.now(), {
      error: 'Choose a time in the future',
    }),
  note: z
    .string()
    .trim()
    .max(MAX_REMINDER_NOTE_CHARACTERS, {
      error: `Note must be at most ${MAX_REMINDER_NOTE_CHARACTERS} characters`,
    }),
});

export type ReminderFormValues = z.infer<typeof reminderFormSchema>;
