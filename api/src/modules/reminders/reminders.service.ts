import { NotFoundError } from '../../errors';
import { prisma } from '../../lib/prisma';
import type { CreateReminderInput } from './reminders.schemas';

// Selected explicitly so applicationId stays out of responses.
const publicReminderFields = {
  id: true,
  remindAt: true,
  note: true,
  sentAt: true,
  failedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface PublicReminder {
  id: string;
  remindAt: Date;
  note: string | null;
  sentAt: Date | null;
  failedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

// The worker picks the reminder up once remindAt passes; nothing is queued here.
export async function createReminder(
  userId: string,
  applicationId: string,
  input: CreateReminderInput,
): Promise<PublicReminder> {
  await assertOwnsApplication(userId, applicationId);
  return prisma.reminder.create({
    data: { ...input, applicationId },
    select: publicReminderFields,
  });
}

// Sent and failed reminders are included, so the list doubles as a history.
export async function listReminders(
  userId: string,
  applicationId: string,
): Promise<PublicReminder[]> {
  await assertOwnsApplication(userId, applicationId);
  return prisma.reminder.findMany({
    where: { applicationId },
    // id breaks ties between reminders set for the same moment.
    orderBy: [{ remindAt: 'asc' }, { id: 'asc' }],
    select: publicReminderFields,
  });
}

export async function deleteReminder(
  userId: string,
  applicationId: string,
  reminderId: string,
): Promise<void> {
  // One query checks all three: the reminder exists, belongs to this
  // application, and the application belongs to this user.
  const { count } = await prisma.reminder.deleteMany({
    where: { id: reminderId, applicationId, application: { userId } },
  });
  if (count === 0) {
    throw new NotFoundError('Reminder not found');
  }
}

// Reminders have no userId, so ownership is checked on the parent application.
// Another user's application looks missing, as elsewhere.
async function assertOwnsApplication(userId: string, applicationId: string): Promise<void> {
  const application = await prisma.application.findFirst({
    where: { id: applicationId, userId },
    select: { id: true },
  });
  if (!application) {
    throw new NotFoundError('Application not found');
  }
}
