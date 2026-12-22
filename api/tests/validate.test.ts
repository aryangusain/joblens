import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestId } from '../src/middleware/requestId';
import { validate } from '../src/middleware/validate';

const schema = z.object({ name: z.string().trim(), address: z.object({ city: z.string() }) });
const paramsSchema = z.object({ id: z.uuid() });
const querySchema = z.object({ limit: z.coerce.number().int().max(100).default(20) });
const validId = '6f1c2b8e-3d4a-4f5b-9c6d-7e8f9a0b1c2d';

// A tiny app that echoes the body its handler receives.
const app = express();
app.use(requestId);
app.use(express.json());
app.post('/', validate({ body: schema }), (req, res) => {
  res.json(req.body);
});
app.post('/items/:id', validate({ params: paramsSchema, body: schema }), (req, res) => {
  res.json({ params: req.params, body: req.body });
});
app.get('/search', validate({ query: querySchema }), (_req, res) => {
  res.json(res.locals.query);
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

describe('validate with params', () => {
  const body = { name: 'Ada', address: { city: 'London' } };

  it('passes on the parsed params and body', async () => {
    const res = await request(app).post(`/items/${validId}`).send(body);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ params: { id: validId }, body });
  });

  it('returns 400 for invalid params, prefixed with "params."', async () => {
    const res = await request(app).post('/items/not-a-uuid').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'params.id', message: expect.any(String) }]);
  });

  it('reports params and body errors together', async () => {
    const res = await request(app).post('/items/not-a-uuid').send({});

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((detail: { field: string }) => detail.field);
    expect(fields).toEqual(['params.id', 'name', 'address']);
  });
});

describe('validate with query', () => {
  it('puts the parsed query, with defaults, in res.locals.query', async () => {
    const res = await request(app).get('/search?extra=1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ limit: 20 });
  });

  it('coerces values, since query strings are always text', async () => {
    const res = await request(app).get('/search?limit=5');

    expect(res.body).toEqual({ limit: 5 });
  });

  it('returns 400 for an invalid query, prefixed with "query."', async () => {
    const res = await request(app).get('/search?limit=500');

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'query.limit', message: expect.any(String) }]);
  });
});
