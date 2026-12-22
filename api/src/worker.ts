import { type Job, Queue, Worker } from 'bullmq';
import { logger } from './config/logger';
import { analyseJobDescription, markAnalysisFailed } from './jobs/analyseJobDescription';
import { ANALYSE_JD_JOB, ANALYSIS_QUEUE, type AnalyseJdJobData } from './jobs/analysisQueue';
import {
  createRedisConnection,
  REMINDERS_QUEUE,
  SCAN_DUE_REMINDERS_JOB,
  SEND_REMINDER_JOB,
  type SendReminderJobData,
} from './jobs/remindersQueue';
import { scanDueReminders } from './jobs/scanDueReminders';
import { markReminderFailed, sendReminder } from './jobs/sendReminder';
import { prisma } from './lib/prisma';

const SCAN_INTERVAL_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

// Separate connections: a Worker blocks its connection while waiting for jobs,
// so the queue can't share it.
const queueConnection = createRedisConnection();
const workerConnection = createRedisConnection();
const analysisWorkerConnection = createRedisConnection();

const queue = new Queue(REMINDERS_QUEUE, { connection: queueConnection });

// Both job types share one queue; the job name says which function runs it.
async function processJob(job: Job): Promise<void> {
  switch (job.name) {
    case SCAN_DUE_REMINDERS_JOB: {
      const queued = await scanDueReminders(queue);
      if (queued > 0) {
        logger.info({ queued }, 'queued due reminders');
      }
      return;
    }
    case SEND_REMINDER_JOB: {
      const { reminderId } = job.data as SendReminderJobData;
      const outcome = await sendReminder(reminderId);
      // Only ids: the email address and note stay out of the logs.
      logger.info({ jobId: job.id, reminderId, outcome }, 'reminder job finished');
      return;
    }
    default:
      throw new Error(`Unknown job name: ${job.name}`);
  }
}

const worker = new Worker(REMINDERS_QUEUE, processJob, { connection: workerConnection });

// Fires after every failed attempt, retried or not.
worker.on('failed', async (job, error) => {
  logger.error(
    { err: error, jobId: job?.id, name: job?.name, attemptsMade: job?.attemptsMade },
    'job failed',
  );
  if (job?.name !== SEND_REMINDER_JOB) {
    return;
  }
  const isLastAttempt = job.attemptsMade >= (job.opts.attempts ?? 1);
  if (!isLastAttempt) {
    return;
  }
  try {
    await markReminderFailed((job.data as SendReminderJobData).reminderId);
  } catch (markError) {
    logger.error({ err: markError, jobId: job.id }, 'could not mark reminder as failed');
  }
});

// Connection problems; ioredis reconnects by itself.
worker.on('error', (error) => {
  logger.error({ err: error }, 'worker error');
});

// A separate queue, so slow LLM calls never hold up reminder emails.
async function processAnalysisJob(job: Job): Promise<void> {
  if (job.name !== ANALYSE_JD_JOB) {
    throw new Error(`Unknown job name: ${job.name}`);
  }
  const { analysisId } = job.data as AnalyseJdJobData;
  const outcome = await analyseJobDescription(analysisId);
  // Only ids: the job description, resume and LLM output stay out of the logs.
  logger.info({ jobId: job.id, analysisId, outcome }, 'analysis job finished');
}

const analysisWorker = new Worker(ANALYSIS_QUEUE, processAnalysisJob, {
  connection: analysisWorkerConnection,
});

analysisWorker.on('failed', async (job, error) => {
  logger.error(
    { err: error, jobId: job?.id, name: job?.name, attemptsMade: job?.attemptsMade },
    'job failed',
  );
  if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) {
    return;
  }
  try {
    await markAnalysisFailed((job.data as AnalyseJdJobData).analysisId);
  } catch (markError) {
    logger.error({ err: markError, jobId: job.id }, 'could not mark analysis as failed');
  }
});

analysisWorker.on('error', (error) => {
  logger.error({ err: error }, 'analysis worker error');
});

async function start(): Promise<void> {
  // An upsert, so restarting the worker updates the schedule instead of adding
  // a second one.
  await queue.upsertJobScheduler(
    SCAN_DUE_REMINDERS_JOB,
    { every: SCAN_INTERVAL_MS },
    {
      name: SCAN_DUE_REMINDERS_JOB,
      // A scan runs every minute; without this, Redis would keep every finished one.
      opts: { removeOnComplete: true, removeOnFail: { count: 100 } },
    },
  );
  logger.info({ queues: [REMINDERS_QUEUE, ANALYSIS_QUEUE] }, 'worker started');
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  logger.info({ signal }, 'shutting down worker');

  // Don't let one stuck job block shutdown forever.
  setTimeout(() => {
    logger.error('shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  // Waits for jobs in progress to finish, so an email isn't cut off midway.
  // Anything interrupted anyway is retried later, which both processors allow.
  await Promise.all([worker.close(), analysisWorker.close()]);
  await queue.close();
  await prisma.$disconnect();
  await Promise.all([
    queueConnection.quit(),
    workerConnection.quit(),
    analysisWorkerConnection.quit(),
  ]);
  logger.info('worker closed');
  process.exit(0);
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

start().catch((error: unknown) => {
  logger.fatal({ err: error }, 'worker failed to start');
  process.exit(1);
});
