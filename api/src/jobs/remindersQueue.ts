import { Redis } from 'ioredis';
import type { JobsOptions } from 'bullmq';
import { env } from '../config/env';

export const REMINDERS_QUEUE = 'reminders';

export const SCAN_DUE_REMINDERS_JOB = 'scan-due-reminders';
export const SEND_REMINDER_JOB = 'send-reminder';

// IDs only: the processor reloads the reminder, so it never acts on stale data.
export interface SendReminderJobData {
  reminderId: string;
}

export const sendReminderJobOptions: JobsOptions = {
  attempts: 3,
  // Waits 30 s, then 60 s, between attempts, giving a brief outage time to pass.
  backoff: { type: 'exponential', delay: 30_000 },
  // Done jobs aren't needed: sentAt in Postgres records the outcome.
  removeOnComplete: true,
  // Failed jobs stay, briefly, so they can be inspected; failedAt is the record.
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

// The job id stops one reminder being queued twice while its job still exists,
// for example if two scans overlap. BullMQ reserves ":" in custom ids.
export function sendReminderJobId(reminderId: string): string {
  return `reminder-${reminderId}`;
}

// BullMQ needs its own connections, set up differently from lib/redis.ts:
// maxRetriesPerRequest must be null, because the worker's blocking commands
// wait indefinitely for new jobs.
export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
}
