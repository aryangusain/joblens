export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  // Runs before each test file is loaded, so env.ts sees these values on import.
  setupFiles: ['<rootDir>/tests/setupEnv.ts'],
  // Runs once before the whole suite.
  globalSetup: '<rootDir>/tests/globalSetup.ts',
  // Test files share one database, so run them one at a time or they would
  // delete each other's rows.
  maxWorkers: 1,
};
