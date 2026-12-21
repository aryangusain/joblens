import { z } from 'zod';

const MIN_PASSWORD_CHARACTERS = 8;
// bcrypt silently ignores everything after 72 bytes. This counts bytes, not
// characters, because one emoji or accented letter takes several.
const MAX_PASSWORD_BYTES = 72;

// Lowercased because the unique constraint on users.email is case-sensitive.
const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const signupSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(MIN_PASSWORD_CHARACTERS)
    .refine((password) => Buffer.byteLength(password) <= MAX_PASSWORD_BYTES, {
      error: `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
    }),
});

// Doesn't repeat the signup password rules: a password that breaks them is
// simply wrong, and should get the same "Invalid credentials" as any other.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export type Credentials = z.infer<typeof signupSchema>;
