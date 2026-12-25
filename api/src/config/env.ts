import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // rediss:// is Redis over TLS, which hosted Redis providers usually require.
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  // How many proxies sit in front of the API. Express needs it to read the real
  // client IP from X-Forwarded-For. Trusting a proxy that isn't there would let
  // clients fake their IP and dodge the per-IP rate limit, so it defaults to 0.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Signs access tokens. HS256 needs a key of at least 32 bytes.
  JWT_SECRET: z.string().min(32),
  // Browsers send an origin with no trailing slash or path, and CORS compares
  // exact strings, so normalise whatever was configured.
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
  // Absolute path of the built frontend, for the API to serve. Set in the Docker
  // image; left out locally, where Vite serves the frontend.
  WEB_DIST_DIR: z.string().min(1).optional(),
  // From the OAuth client in Google Cloud Console.
  GOOGLE_CLIENT_ID: z.string().trim().min(1),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1),
  RESEND_API_KEY: z.string().min(1),
  // Plain text rather than z.email(), so a display name works:
  // "JobLens <reminders@example.com>". Resend rejects anything invalid.
  EMAIL_FROM: z.string().trim().min(1),
  // Used only by the worker, through ai/llmClient.ts.
  GEMINI_API_KEY: z.string().min(1),
  // A setting rather than code, so moving to a newer model needs no deploy.
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
});

export type Env = z.infer<typeof envSchema>;

// Takes its input as a parameter so tests can check bad config without
// touching process.env or exiting.
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

function loadEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    // The logger needs a valid env, so it isn't available yet.
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

export const env = loadEnvOrExit();
