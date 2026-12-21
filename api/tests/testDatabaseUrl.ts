// Same server as development, but a separate database, so tests never touch dev data.
export const TEST_DATABASE_URL = 'postgresql://joblens:joblens@localhost:5432/joblens_test';
