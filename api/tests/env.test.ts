import { parseEnv } from '../src/config/env';

const WEB_ORIGIN = 'http://localhost:5173';
const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
const JWT_SECRET = 'x'.repeat(32);
const required = { WEB_ORIGIN, DATABASE_URL, JWT_SECRET };

describe('parseEnv', () => {
  it('parses valid config and converts PORT to a number', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      ...required,
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      LOG_LEVEL: 'warn',
      ...required,
    });
  });

  it('applies defaults', () => {
    expect(parseEnv(required)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      ...required,
    });
  });

  it('removes a trailing slash from WEB_ORIGIN', () => {
    expect(parseEnv({ ...required, WEB_ORIGIN: `${WEB_ORIGIN}/` }).WEB_ORIGIN).toBe(WEB_ORIGIN);
  });

  it.each([
    ['PORT', { ...required, PORT: 'abc' }],
    ['PORT', { ...required, PORT: '70000' }],
    ['LOG_LEVEL', { ...required, LOG_LEVEL: 'loud' }],
    ['WEB_ORIGIN', { ...required, WEB_ORIGIN: 'not-a-url' }],
    ['WEB_ORIGIN', { ...required, WEB_ORIGIN: undefined }],
    ['DATABASE_URL', { ...required, DATABASE_URL: undefined }],
    ['DATABASE_URL', { ...required, DATABASE_URL: 'mysql://localhost/db' }],
    ['JWT_SECRET', { ...required, JWT_SECRET: undefined }],
    ['JWT_SECRET', { ...required, JWT_SECRET: 'too-short' }],
  ])('names %s when it is invalid: %j', (name, source) => {
    expect(() => parseEnv(source)).toThrow(name);
  });
});
