import { randomUUID } from 'node:crypto';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './resetDatabase';

// Prisma's error code for a unique constraint violation.
const UNIQUE_VIOLATION = { code: 'P2002' };

function createUser(email: string) {
  return prisma.user.create({ data: { email, googleId: `google-${email}` } });
}

function createRefreshToken(userId: string, tokenHash: string) {
  return prisma.refreshToken.create({
    data: { userId, tokenHash, familyId: randomUUID(), expiresAt: new Date('2030-01-01') },
  });
}

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe('users', () => {
  it('rejects a duplicate email', async () => {
    await createUser('a@example.com');

    await expect(createUser('a@example.com')).rejects.toMatchObject(UNIQUE_VIOLATION);
  });
});

describe('refresh_tokens', () => {
  it('rejects a duplicate token hash', async () => {
    const user = await createUser('a@example.com');
    await createRefreshToken(user.id, 'same-hash');

    await expect(createRefreshToken(user.id, 'same-hash')).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it("deletes a user's tokens with the user, and nobody else's", async () => {
    const deleted = await createUser('deleted@example.com');
    const kept = await createUser('kept@example.com');
    await createRefreshToken(deleted.id, 'deleted-hash');
    await createRefreshToken(kept.id, 'kept-hash');

    await prisma.user.delete({ where: { id: deleted.id } });

    const remaining = await prisma.refreshToken.findMany();
    expect(remaining.map((token) => token.tokenHash)).toEqual(['kept-hash']);
  });
});

describe('applications and status_events', () => {
  function createApplicationWithEvent(userId: string, company: string) {
    return prisma.application.create({
      data: {
        userId,
        company,
        role: 'Engineer',
        statusEvents: { create: { toStatus: 'APPLIED' } },
      },
    });
  }

  it("deletes a user's applications and their history with the user, and nobody else's", async () => {
    const deleted = await createUser('deleted@example.com');
    const kept = await createUser('kept@example.com');
    await createApplicationWithEvent(deleted.id, 'Deleted Co');
    const keptApplication = await createApplicationWithEvent(kept.id, 'Kept Co');

    await prisma.user.delete({ where: { id: deleted.id } });

    const applications = await prisma.application.findMany();
    expect(applications.map((application) => application.company)).toEqual(['Kept Co']);
    const events = await prisma.statusEvent.findMany();
    expect(events.map((event) => event.applicationId)).toEqual([keptApplication.id]);
  });
});

describe('reminders', () => {
  it("deletes a user's reminders with the user, and nobody else's", async () => {
    const deleted = await createUser('deleted@example.com');
    const kept = await createUser('kept@example.com');
    const withReminder = (userId: string, company: string) =>
      prisma.application.create({
        data: { userId, company, role: 'Engineer', reminders: { create: { remindAt: new Date() } } },
      });
    await withReminder(deleted.id, 'Deleted Co');
    const keptApplication = await withReminder(kept.id, 'Kept Co');

    await prisma.user.delete({ where: { id: deleted.id } });

    const reminders = await prisma.reminder.findMany();
    expect(reminders.map((reminder) => reminder.applicationId)).toEqual([keptApplication.id]);
  });
});
