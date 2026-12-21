import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';

export async function resetDatabase(): Promise<void> {
  const databaseName = new URL(env.DATABASE_URL).pathname.slice(1);
  if (!databaseName.endsWith('_test')) {
    throw new Error(`Refusing to delete data from "${databaseName}": not a test database`);
  }

  // Everything belongs to a user, so cascade deletes empty the other tables.
  await prisma.user.deleteMany();
}
