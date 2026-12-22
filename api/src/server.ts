import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { closeAnalysisQueue } from './jobs/analysisQueue';
import { prisma } from './lib/prisma';
import { redis } from './lib/redis';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const server = createApp().listen(env.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'server failed to start');
    process.exit(1);
  }
  logger.info({ port: env.PORT }, 'server listening');
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'shutting down');

  // Don't let one stuck request block shutdown forever. unref() means this
  // timer won't keep the process alive by itself.
  setTimeout(() => {
    logger.error('shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  // Stops accepting connections; the callback runs once in-flight requests finish.
  // Postgres and Redis close last because those requests may still need them.
  server.close(async () => {
    await prisma.$disconnect();
    await closeAnalysisQueue();
    await redis.quit();
    logger.info('server closed');
    process.exit(0);
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
