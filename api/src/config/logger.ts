import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.LOG_LEVEL,
  // Safety net: these headers carry tokens, so hide them if a request is ever logged.
  redact: ['req.headers.authorization', 'req.headers.cookie'],
});
