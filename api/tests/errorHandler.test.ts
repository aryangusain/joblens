import express from 'express';
import request from 'supertest';
import { AppError } from '../src/errors';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestId } from '../src/middleware/requestId';

// A tiny app whose only route throws the given error.
function appThatThrows(error: unknown) {
  const app = express();
  app.use(requestId);
  app.get('/', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('formats an AppError with its status, code and details', async () => {
    const error = new AppError(409, 'CONFLICT', 'Already exists', [{ field: 'email' }]);

    const res = await request(appThatThrows(error)).get('/');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'CONFLICT', message: 'Already exists', details: [{ field: 'email' }] },
    });
  });

  it('hides the message and stack of unknown errors', async () => {
    const res = await request(appThatThrows(new Error('db password is hunter2'))).get('/');

    expect(res.status).toBe(500);
    // Exact match, so any leaked field would fail the test.
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
  });
});
