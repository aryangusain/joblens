import { execSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './testDatabaseUrl';

// Applies the real migrations, creating the test database on the first run.
export default function globalSetup(): void {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    // Hide the normal output; if the command fails, the thrown error includes stderr.
    stdio: 'pipe',
  });
}
