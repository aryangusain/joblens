import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestId } from '../src/middleware/requestId';
import { validate } from '../src/middleware/validate';

const schema = z.object({ name: z.string().trim(), address: z.object({ city: z.string() }) });

// A tiny app that echoes the body its handler receives.
const app = express();
app.use(requestId);
app.use(express.json());
app.post('/', validate({ body: schema }), (req, res) => {
  res.json(req.body);
});
app.use(errorHandler);

describe('validate', () => {
  it('passes on the parsed body, without unknown fields', async () => {
    const res = await request(app)
      .post('/')
      .send({ name: ' Ada ', address: { city: 'London' }, isAdmin: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: 'Ada', address: { city: 'London' } });
  });

  it('returns 400 naming every invalid field', async () => {
    const res = await request(app).post('/').send({ name: 1, address: {} });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: [
        { field: 'name', message: expect.any(String) },
        { field: 'address.city', message: expect.any(String) },
      ],
    });
  });

  it('returns 400 when there is no body', async () => {
    const res = await request(app).post('/');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
