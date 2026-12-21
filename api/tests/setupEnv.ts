import { TEST_DATABASE_URL } from './testDatabaseUrl';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.WEB_ORIGIN = 'http://localhost:5173';
process.env.DATABASE_URL = TEST_DATABASE_URL;
