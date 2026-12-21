import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Signs access tokens. HS256 needs a key of at least 32 bytes.
  JWT_SECRET: z.string().min(32),
  // Browsers send an origin with no trailing slash or path, and CORS compares
  // exact strings, so normalise whatever was configured.
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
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
