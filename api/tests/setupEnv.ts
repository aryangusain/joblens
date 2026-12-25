import { TEST_DATABASE_URL } from './testDatabaseUrl';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.WEB_ORIGIN = 'http://localhost:5173';
process.env.DATABASE_URL = TEST_DATABASE_URL;
// Database 1, so FLUSHDB in tests never touches development data in database 0.
process.env.REDIS_URL = 'redis://localhost:6379/1';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
// Never used for real: tests mock lib/googleAuth.ts or the library behind it.
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
// Never used for real: tests mock lib/email.ts.
process.env.RESEND_API_KEY = 're_test_not_a_real_key';
process.env.EMAIL_FROM = 'JobLens <test@example.com>';
// Never used for real: tests mock ai/llmClient.ts.
process.env.GEMINI_API_KEY = 'test-not-a-real-key';
