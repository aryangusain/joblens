import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { logger } from '../config/logger';

declare global {
  // Express only allows adding fields to Request through this namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      log: Logger;
    }
  }
}

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = randomUUID();
  const startedAt = performance.now();
  // Read these now because routers rewrite req.path. The query string is left
  // out as it may hold user data such as search terms.
  const { method, path } = req;

  // Every line logged through req.log carries the requestId.
  req.log = logger.child({ requestId: id });
  res.setHeader('X-Request-Id', id);

  res.on('finish', () => {
    const durationMs = Math.round(performance.now() - startedAt);
    req.log.info({ method, path, status: res.statusCode, durationMs }, 'request completed');
  });

  next();
}
