import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app';
import { redis } from '../src/lib/redis';

// A stand-in for web/dist, so these tests don't need a frontend build.
const webDistDir = mkdtempSync(path.join(tmpdir(), 'joblens-web-'));
mkdirSync(path.join(webDistDir, 'assets'));
writeFileSync(path.join(webDistDir, 'index.html'), '<title>JobLens</title>');
writeFileSync(path.join(webDistDir, 'favicon.svg'), '<svg></svg>');
writeFileSync(path.join(webDistDir, 'assets', 'index-abc123.js'), 'console.log("hi");');

const app = createApp(webDistDir);

afterAll(async () => {
  rmSync(webDistDir, { recursive: true });
  await redis.quit();
});

describe('serving the frontend', () => {
  it.each(['/', '/applications/123?from=email'])('serves the page at %s', async (url) => {
    const res = await request(app).get(url);

    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>JobLens</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('lets browsers cache assets for a year', async () => {
    const res = await request(app).get('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('serves other files, such as the favicon', async () => {
    const res = await request(app).get('/favicon.svg');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/svg+xml');
  });

  it.each(['/api/v1/nope', '/assets/old-build.js'])('returns a JSON 404 for %s', async (url) => {
    const res = await request(app).get(url);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('still answers API routes', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.body).toEqual({ data: { status: 'ok' } });
  });

  it('serves no pages when no folder is configured', async () => {
    const res = await request(createApp()).get('/');

    expect(res.status).toBe(404);
  });
});
