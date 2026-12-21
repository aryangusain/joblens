import { parseEnv } from '../src/config/env';

const WEB_ORIGIN = 'http://localhost:5173';

describe('parseEnv', () => {
  it('parses valid config and converts PORT to a number', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      WEB_ORIGIN,
    });

    expect(env).toEqual({ NODE_ENV: 'production', PORT: 8080, LOG_LEVEL: 'warn', WEB_ORIGIN });
  });

  it('applies defaults', () => {
    expect(parseEnv({ WEB_ORIGIN })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      WEB_ORIGIN,
    });
  });

  it('removes a trailing slash from WEB_ORIGIN', () => {
    expect(parseEnv({ WEB_ORIGIN: `${WEB_ORIGIN}/` }).WEB_ORIGIN).toBe(WEB_ORIGIN);
  });

  it.each([
    ['PORT', { WEB_ORIGIN, PORT: 'abc' }],
    ['PORT', { WEB_ORIGIN, PORT: '70000' }],
    ['LOG_LEVEL', { WEB_ORIGIN, LOG_LEVEL: 'loud' }],
    ['WEB_ORIGIN', { WEB_ORIGIN: 'not-a-url' }],
    ['WEB_ORIGIN', {}],
  ])('names %s when it is invalid: %j', (name, source) => {
    expect(() => parseEnv(source)).toThrow(name);
  });
});
