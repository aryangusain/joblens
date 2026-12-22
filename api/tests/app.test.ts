import request from 'supertest';
import { createApp } from '../src/app';
import { redis } from '../src/lib/redis';

const app = createApp();

// Importing the app opens the Redis connection, which would keep Jest running.
afterAll(() => redis.quit());

describe('GET /api/v1/health', () => {
  it('returns ok with a request id', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('gives each request a different id', async () => {
    const first = await request(app).get('/api/v1/health');
    const second = await request(app).get('/api/v1/health');

    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });
});

describe('unmatched routes', () => {
  it('returns 404 in the standard error format', async () => {
    const res = await request(app).get('/api/v1/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
});

describe('malformed JSON', () => {
  it('returns 400', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('CORS', () => {
  it('allows the frontend origin with credentials', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not allow any other origin', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'http://evil.example');

    // The header always names our frontend, so the browser blocks other origins.
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});
