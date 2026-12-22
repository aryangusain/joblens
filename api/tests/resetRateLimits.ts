import { once } from 'node:events';
import { env } from '../src/config/env';
import { redis } from '../src/lib/redis';

// Clears every rate limit counter, so each test starts with a full allowance.
export async function resetRateLimits(): Promise<void> {
  const databaseIndex = new URL(env.REDIS_URL).pathname.slice(1);
  if (databaseIndex !== '1') {
    throw new Error(`Refusing to flush Redis database "${databaseIndex}": tests use database 1`);
  }

  // The client has no offline queue, so a command sent before it has finished
  // connecting would fail instead of waiting.
  if (redis.status !== 'ready') {
    await once(redis, 'ready');
  }
  await redis.flushdb();
}
