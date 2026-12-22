import { Redis } from 'ioredis';
import { env } from '../config/env';
import { logger } from '../config/logger';

// The API's one shared connection, used for rate limits.
export const redis = new Redis(env.REDIS_URL, {
  // By default ioredis queues commands while disconnected and sends them on
  // reconnect, so requests would hang during an outage. Failing at once lets the
  // rate limiter fail open instead.
  enableOfflineQueue: false,
});

// ioredis reconnects by itself. Without a listener, every failed attempt would
// print an "unhandled error event" warning outside our logger.
redis.on('error', (error) => {
  logger.warn({ err: error }, 'redis connection error');
});
