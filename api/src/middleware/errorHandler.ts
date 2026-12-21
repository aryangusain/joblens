import type { NextFunction, Request, Response } from 'express';
import { AppError, NotFoundError } from '../errors';

// Registered after all routes, so reaching it means nothing matched.
export function notFoundHandler(): void {
  throw new NotFoundError('Route not found');
}

// Express recognises error middleware by its four parameters.
export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // The response has already started, so let Express close the connection.
  if (res.headersSent) {
    next(error);
    return;
  }

  const appError = toAppError(error);
  if (appError.statusCode >= 500) {
    req.log.error({ err: error }, 'unhandled error');
  }

  res.status(appError.statusCode).json({
    error: {
      code: appError.code,
      message: appError.message,
      // JSON.stringify drops undefined, so details only appears when set.
      details: appError.details,
    },
  });
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (isExpressClientError(error)) {
    return new AppError(400, 'BAD_REQUEST', 'Request could not be parsed');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
}

// Express and its JSON parser put a 4xx status on errors caused by the client,
// such as malformed JSON or an oversized body.
function isExpressClientError(error: unknown): boolean {
  return (
    error instanceof Error &&
    'status' in error &&
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  );
}
