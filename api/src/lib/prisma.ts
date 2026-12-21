import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../config/env';
import { PrismaClient } from '../generated/prisma/client';

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  // The driver waits forever by default; fail instead if Postgres is unreachable.
  connectionTimeoutMillis: 5_000,
});

// One shared client, because each client opens its own connection pool.
export const prisma = new PrismaClient({ adapter });
