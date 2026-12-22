import { sendEmail } from '../lib/email';
import { prisma } from '../lib/prisma';

export type SendReminderOutcome = 'sent' | 'skipped';

// BullMQ may run a job more than once (at-least-once delivery), so this must be
// safe to repeat: it reloads the reminder and does nothing if it's already done.
export async function sendReminder(reminderId: string): Promise<SendReminderOutcome> {
  const reminder = await prisma.reminder.findUnique({
    where: { id: reminderId },
    select: {
      note: true,
      sentAt: true,
      failedAt: true,
      application: {
        select: { company: true, role: true, jobUrl: true, user: { select: { email: true } } },
      },
    },
  });
  // Deleted since it was queued, or an earlier run already finished it.
  if (!reminder || reminder.sentAt || reminder.failedAt) {
    return 'skipped';
  }

  const { application } = reminder;
  await sendEmail({
    to: application.user.email,
    subject: `Follow up: ${application.role} at ${application.company}`,
    text: reminderEmailText(application, reminder.note),
    // If we crash after sending but before saving sentAt, the retry reuses this
    // key and Resend doesn't send a second email.
    idempotencyKey: `reminder-${reminderId}`,
  });

  // updateMany because update can't add the sentAt: null condition, which
  // keeps the first time recorded if two runs overlap.
  await prisma.reminder.updateMany({
    where: { id: reminderId, sentAt: null },
    data: { sentAt: new Date() },
  });
  return 'sent';
}

// Called after the last attempt fails, so the scanner stops queuing it.
export async function markReminderFailed(reminderId: string): Promise<void> {
  await prisma.reminder.updateMany({
    where: { id: reminderId, sentAt: null },
    data: { failedAt: new Date() },
  });
}

function reminderEmailText(
  application: { company: string; role: string; jobUrl: string | null },
  note: string | null,
): string {
  const lines = [
    `This is your reminder to follow up on your application for ${application.role} at ${application.company}.`,
  ];
  if (note) {
    lines.push('', `Your note: ${note}`);
  }
  if (application.jobUrl) {
    lines.push('', `Job posting: ${application.jobUrl}`);
  }
  lines.push('', '— JobLens');
  return lines.join('\n');
}
