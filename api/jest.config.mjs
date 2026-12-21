export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  // Runs before each test file is loaded, so env.ts sees these values on import.
  setupFiles: ['<rootDir>/tests/setupEnv.ts'],
};
