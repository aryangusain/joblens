import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../errors';

interface RequestSchemas {
  body: ZodType;
}

// Replaces req.body with the parsed value, so controllers only see checked and
// normalised data, with unknown fields removed.
export function validate(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schemas.body.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        // Empty when the body as a whole is wrong, for example missing.
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw new ValidationError(details);
    }

    req.body = result.data;
    next();
  };
}
