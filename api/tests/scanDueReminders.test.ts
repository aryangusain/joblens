import { scanDueReminders } from '../src/jobs/scanDueReminders';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './resetDatabase';

const HOUR_MS = 60 * 60 * 1000;

// Stands in for the BullMQ queue; only addBulk is used.
const queue = { addBulk: jest.fn() };

let applicationId: string;

function createReminder(remindAt: Date, fields: { sentAt?: Date; failedAt?: Date } = {}) {
  return prisma.reminder.create({ data: { applicationId, remindAt, ...fields } });
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * HOUR_MS);
}

beforeEach(async () => {
  await resetDatabase();
  queue.addBulk.mockReset();
  const user = await prisma.user.create({
    data: { email: 'ada@example.com', passwordHash: 'fake-hash' },
  });
  const application = await prisma.application.create({
    data: { userId: user.id, company: 'Acme', role: 'Engineer' },
  });
  applicationId = application.id;
});
afterAll(() => prisma.$disconnect());

describe('scanDueReminders', () => {
  it('queues one send job per due reminder, oldest first, and nothing else', async () => {
    const overdue = await createReminder(hoursFromNow(-2));
    const due = await createReminder(hoursFromNow(-1));
    await createReminder(hoursFromNow(1));
    await createReminder(hoursFromNow(-1), { sentAt: new Date() });
    await createReminder(hoursFromNow(-1), { failedAt: new Date() });

    const queued = await scanDueReminders(queue);

    expect(queued).toBe(2);
    expect(queue.addBulk).toHaveBeenCalledTimes(1);
    expect(queue.addBulk).toHaveBeenCalledWith([
      {
        name: 'send-reminder',
        data: { reminderId: overdue.id },
        opts: expect.objectContaining({ jobId: `reminder-${overdue.id}`, attempts: 3 }),
      },
      {
        name: 'send-reminder',
        data: { reminderId: due.id },
        opts: expect.objectContaining({ jobId: `reminder-${due.id}`, attempts: 3 }),
      },
    ]);
  });

  it('queues nothing when no reminder is due', async () => {
    await createReminder(hoursFromNow(1));

    expect(await scanDueReminders(queue)).toBe(0);
    expect(queue.addBulk).not.toHaveBeenCalled();
  });
});
