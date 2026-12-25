import { parseEnv } from '../src/config/env';

const WEB_ORIGIN = 'http://localhost:5173';
const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
const REDIS_URL = 'redis://localhost:6379/0';
const JWT_SECRET = 'x'.repeat(32);
const GOOGLE_CLIENT_ID = 'google-id';
const GOOGLE_CLIENT_SECRET = 'google-secret';
const RESEND_API_KEY = 're_123';
const EMAIL_FROM = 'JobLens <reminders@example.com>';
const GEMINI_API_KEY = 'gemini-123';
const required = {
  WEB_ORIGIN,
  DATABASE_URL,
  REDIS_URL,
  JWT_SECRET,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  RESEND_API_KEY,
  EMAIL_FROM,
  GEMINI_API_KEY,
};

describe('parseEnv', () => {
  it('parses valid config and converts numbers', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      TRUST_PROXY: '1',
      GEMINI_MODEL: 'gemini-test-model',
      ...required,
    });

    expect(env).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      LOG_LEVEL: 'warn',
      TRUST_PROXY: 1,
      GEMINI_MODEL: 'gemini-test-model',
      ...required,
    });
  });

  it('applies defaults', () => {
    expect(parseEnv(required)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      TRUST_PROXY: 0,
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
      ...required,
    });
  });

  it('accepts a TLS Redis URL', () => {
    const tlsUrl = 'rediss://user:pass@redis.example.com:6380';
    expect(parseEnv({ ...required, REDIS_URL: tlsUrl }).REDIS_URL).toBe(tlsUrl);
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
    ['REDIS_URL', { ...required, REDIS_URL: undefined }],
    ['REDIS_URL', { ...required, REDIS_URL: 'http://localhost:6379' }],
    ['TRUST_PROXY', { ...required, TRUST_PROXY: '-1' }],
    ['TRUST_PROXY', { ...required, TRUST_PROXY: 'yes' }],
    ['JWT_SECRET', { ...required, JWT_SECRET: undefined }],
    ['JWT_SECRET', { ...required, JWT_SECRET: 'too-short' }],
    ['GOOGLE_CLIENT_ID', { ...required, GOOGLE_CLIENT_ID: undefined }],
    ['GOOGLE_CLIENT_ID', { ...required, GOOGLE_CLIENT_ID: '' }],
    ['GOOGLE_CLIENT_SECRET', { ...required, GOOGLE_CLIENT_SECRET: undefined }],
    ['GOOGLE_CLIENT_SECRET', { ...required, GOOGLE_CLIENT_SECRET: '' }],
    ['RESEND_API_KEY', { ...required, RESEND_API_KEY: undefined }],
    ['RESEND_API_KEY', { ...required, RESEND_API_KEY: '' }],
    ['EMAIL_FROM', { ...required, EMAIL_FROM: undefined }],
    ['EMAIL_FROM', { ...required, EMAIL_FROM: '   ' }],
    ['GEMINI_API_KEY', { ...required, GEMINI_API_KEY: undefined }],
    ['GEMINI_API_KEY', { ...required, GEMINI_API_KEY: '' }],
    ['GEMINI_MODEL', { ...required, GEMINI_MODEL: '  ' }],
  ])('names %s when it is invalid: %j', (name, source) => {
    expect(() => parseEnv(source)).toThrow(name);
  });
});
