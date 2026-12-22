import type { Queue } from 'bullmq';
import { prisma } from '../lib/prisma';
import {
  SEND_REMINDER_JOB,
  type SendReminderJobData,
  sendReminderJobId,
  sendReminderJobOptions,
} from './remindersQueue';

// Enough for one minute's worth in this app; the rest wait for the next scan.
const MAX_REMINDERS_PER_SCAN = 100;

// Runs every minute. Queues one send job per due reminder rather than sending
// here, so each email gets its own retries and one failure can't block the rest.
// Returns how many it queued, for the log.
export async function scanDueReminders(queue: Pick<Queue, 'addBulk'>): Promise<number> {
  const due = await prisma.reminder.findMany({
    // sentAt: null lets Postgres use the partial index on remind_at.
    where: { sentAt: null, failedAt: null, remindAt: { lte: new Date() } },
    orderBy: { remindAt: 'asc' },
    take: MAX_REMINDERS_PER_SCAN,
    select: { id: true },
  });
  if (due.length === 0) {
    return 0;
  }

  await queue.addBulk(
    due.map(({ id }) => ({
      name: SEND_REMINDER_JOB,
      data: { reminderId: id } satisfies SendReminderJobData,
      opts: { ...sendReminderJobOptions, jobId: sendReminderJobId(id) },
    })),
  );
  return due.length;
}
