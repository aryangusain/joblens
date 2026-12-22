import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../errors';

interface RequestSchemas {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
}

interface FieldError {
  field: string;
  message: string;
}

// Replaces req.body and req.params with the parsed values, so controllers only
// see checked and normalised data, with unknown fields removed. Every part is
// checked before failing, so the client sees all its mistakes at once.
//
// The parsed query goes in res.locals.query instead: Express 5 makes req.query
// a getter that re-parses the URL, so assigning to it doesn't stick.
export function validate(schemas: RequestSchemas) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: FieldError[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (result.success) {
        // Route params are always strings, so the parsed value still fits.
        req.params = result.data as Request['params'];
      } else {
        errors.push(...toFieldErrors(result.error.issues, 'params'));
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (result.success) {
        res.locals.query = result.data;
      } else {
        errors.push(...toFieldErrors(result.error.issues, 'query'));
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (result.success) {
        req.body = result.data;
      } else {
        errors.push(...toFieldErrors(result.error.issues));
      }
    }

    if (errors.length > 0) {
      throw new ValidationError(errors);
    }
    next();
  };
}

// Body fields keep their bare names, as before; other parts are prefixed
// (e.g. "params.id") so the client can tell where the problem is.
function toFieldErrors(
  issues: { path: PropertyKey[]; message: string }[],
  prefix?: string,
): FieldError[] {
  return issues.map((issue) => ({
    // Empty when the body as a whole is wrong, for example missing.
    field: [prefix, ...issue.path.map(String)].filter(Boolean).join('.'),
    message: issue.message,
  }));
}
