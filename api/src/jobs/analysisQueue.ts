import { type JobsOptions, Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { createRedisConnection } from './remindersQueue';

export const ANALYSIS_QUEUE = 'analysis';
export const ANALYSE_JD_JOB = 'analyse-jd';

// IDs only: the processor reloads the analysis and resume, so the text never
// sits in Redis and the job can't act on stale data.
export interface AnalyseJdJobData {
  analysisId: string;
}

export const analyseJdJobOptions: JobsOptions = {
  attempts: 3,
  // Waits 10 s, then 20 s: enough for a brief LLM outage or rate limit to pass,
  // short enough that the user isn't left polling for long.
  backoff: { type: 'exponential', delay: 10_000 },
  // The outcome lives in jd_analyses, so finished jobs aren't needed.
  removeOnComplete: true,
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

// The API's queue, created on first use rather than on import, so tests and
// routes that never enqueue don't open a Redis connection.
let connection: Redis | undefined;
let queue: Queue | undefined;

function getQueue(): Queue {
  if (!queue) {
    connection = createRedisConnection();
    queue = new Queue(ANALYSIS_QUEUE, { connection });
  }
  return queue;
}

// BullMQ waits for Redis to be ready before adding a job, however the
// connection is configured, so during an outage add() would hang the request.
const ENQUEUE_TIMEOUT_MS = 5_000;

export async function enqueueAnalysis(analysisId: string): Promise<void> {
  const data: AnalyseJdJobData = { analysisId };
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error('Timed out queuing analysis job')),
      ENQUEUE_TIMEOUT_MS,
    );
  });
  try {
    await Promise.race([getQueue().add(ANALYSE_JD_JOB, data, analyseJdJobOptions), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Called on shutdown. Does nothing if nothing was ever enqueued.
export async function closeAnalysisQueue(): Promise<void> {
  await queue?.close();
  await connection?.quit();
}
