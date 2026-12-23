import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';
import { TooManyRequestsError } from '../errors';
import { redis } from '../lib/redis';

const WINDOW_SECONDS = 60;

// Low, because these routes check passwords: this slows down password guessing.
const authLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:auth',
  points: 5,
  duration: WINDOW_SECONDS,
  // Skip Redis straight away while it's disconnected rather than waiting on it.
  rejectIfRedisNotReady: true,
});

// Higher, because the frontend refreshes on every page load. These routes take a
// random token rather than a password, so guessing isn't a realistic attack.
const sessionLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:session',
  points: 30,
  duration: WINDOW_SECONDS,
  rejectIfRedisNotReady: true,
});

const userLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:user',
  points: 100,
  duration: WINDOW_SECONDS,
  rejectIfRedisNotReady: true,
});

// Counts each request against the key, and rejects it with 429 once the key is
// over its limit for the current window.
function rateLimit(limiter: RateLimiterRedis, keyFor: (req: Request) => string): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await limiter.consume(keyFor(req));
    } catch (error) {
      // The library rejects with a RateLimiterRes when the limit is reached,
      // and with an Error when Redis itself failed.
      if (error instanceof RateLimiterRes) {
        res.set('Retry-After', String(Math.ceil(error.msBeforeNext / 1000)));
        throw new TooManyRequestsError();
      }
      // Fail open: a Redis outage shouldn't take down an API whose data lives in
      // Postgres. The cost is no rate limits until Redis is back.
      req.log.error({ err: error }, 'rate limiter unavailable, allowing request');
    }
    next();
  };
}

// req.ip is only undefined if the socket has already closed.
export const authRateLimit = rateLimit(authLimiter, (req) => req.ip ?? 'unknown');
export const sessionRateLimit = rateLimit(sessionLimiter, (req) => req.ip ?? 'unknown');

// Must run after requireAuth, which sets req.userId.
export const userRateLimit = rateLimit(userLimiter, (req) => req.userId);
