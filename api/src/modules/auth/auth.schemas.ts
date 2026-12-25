import { z } from 'zod';
import { env } from '../../config/env';

const DEFAULT_RETURN_TO = '/applications';
// It is stored in a cookie, and browsers drop cookies over 4 KB.
const MAX_RETURN_TO_CHARACTERS = 2000;

// The page to open after login. A bad value falls back to the default instead of
// failing, because the user would only see a page of JSON.
export const googleLoginQuerySchema = z.object({
  returnTo: z
    .string()
    .max(MAX_RETURN_TO_CHARACTERS)
    .refine(isOwnPath)
    .catch(DEFAULT_RETURN_TO),
});

export type GoogleLoginQuery = z.infer<typeof googleLoginQuerySchema>;

// What we remember in a cookie while the user is at Google.
export const googleFlowSchema = z.object({
  state: z.string().min(1),
  codeVerifier: z.string().min(1),
  returnTo: z.string().refine(isOwnPath),
});

export type GoogleFlow = z.infer<typeof googleFlowSchema>;

// Google sends a code if the user agreed, or an error if they didn't.
export const googleCallbackQuerySchema = z.object({
  state: z.string(),
  code: z.string().optional(),
  error: z.string().optional(),
});

// Without this check, a link to our login could send people on to another site.
// Resolving the URL catches the forms that only look like paths, such as
// "//evil.com" and "/\evil.com".
function isOwnPath(value: string): boolean {
  return (
    value.startsWith('/') &&
    URL.canParse(value, env.WEB_ORIGIN) &&
    new URL(value, env.WEB_ORIGIN).origin === env.WEB_ORIGIN
  );
}
