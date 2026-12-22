import { markReminderFailed, sendReminder } from '../src/jobs/sendReminder';
import { sendEmail } from '../src/lib/email';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './resetDatabase';

// Replaces the Resend wrapper, so no test sends a real email.
jest.mock('../src/lib/email');
const sendEmailMock = jest.mocked(sendEmail);

async function createReminder(fields: { note?: string; sentAt?: Date; failedAt?: Date } = {}) {
  const user = await prisma.user.create({
    data: { email: 'ada@example.com', passwordHash: 'fake-hash' },
  });
  const application = await prisma.application.create({
    data: {
      userId: user.id,
      company: 'Acme',
      role: 'Backend Engineer',
      jobUrl: 'https://acme.example/jobs/1',
    },
  });
  return prisma.reminder.create({
    data: { applicationId: application.id, remindAt: new Date(), ...fields },
  });
}

function findReminder(id: string) {
  return prisma.reminder.findUniqueOrThrow({ where: { id } });
}

beforeEach(async () => {
  await resetDatabase();
  sendEmailMock.mockReset();
});
afterAll(() => prisma.$disconnect());

describe('sendReminder', () => {
  it('emails the user and records when it was sent', async () => {
    const reminder = await createReminder({ note: 'Ask about the team' });

    const outcome = await sendReminder(reminder.id);

    expect(outcome).toBe('sent');
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledWith({
      to: 'ada@example.com',
      subject: 'Follow up: Backend Engineer at Acme',
      text: expect.stringContaining('Your note: Ask about the team'),
      idempotencyKey: `reminder-${reminder.id}`,
    });
    expect(sendEmailMock.mock.calls[0]?.[0].text).toContain('https://acme.example/jobs/1');
    expect((await findReminder(reminder.id)).sentAt).toBeInstanceOf(Date);
  });

  it.each([
    ['already sent', { sentAt: new Date('2026-01-01') }],
    ['already failed', { failedAt: new Date('2026-01-01') }],
  ])('does nothing if the reminder was %s', async (_case, fields) => {
    const reminder = await createReminder(fields);

    expect(await sendReminder(reminder.id)).toBe('skipped');
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('does nothing if the reminder was deleted', async () => {
    const reminder = await createReminder();
    await prisma.reminder.delete({ where: { id: reminder.id } });

    expect(await sendReminder(reminder.id)).toBe('skipped');
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('sends only once when run twice', async () => {
    const reminder = await createReminder();

    await sendReminder(reminder.id);
    await sendReminder(reminder.id);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });

  it('throws and leaves sentAt empty when sending fails, so the job is retried', async () => {
    const reminder = await createReminder();
    sendEmailMock.mockRejectedValueOnce(new Error('Resend is down'));

    await expect(sendReminder(reminder.id)).rejects.toThrow('Resend is down');
    expect((await findReminder(reminder.id)).sentAt).toBeNull();
  });
});

describe('markReminderFailed', () => {
  it('records the failure', async () => {
    const reminder = await createReminder();

    await markReminderFailed(reminder.id);

    expect((await findReminder(reminder.id)).failedAt).toBeInstanceOf(Date);
  });

  it('leaves a sent reminder alone', async () => {
    const reminder = await createReminder({ sentAt: new Date('2026-01-01') });

    await markReminderFailed(reminder.id);

    expect((await findReminder(reminder.id)).failedAt).toBeNull();
  });
});
