import { z } from 'zod';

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
