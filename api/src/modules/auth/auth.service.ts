import { randomUUID } from 'node:crypto';
import { UnauthorizedError } from '../../errors';
import type { GoogleAccount } from '../../lib/googleAuth';
import { prisma } from '../../lib/prisma';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './auth.tokens';

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Selected explicitly so the Google id and resume can't end up in a response.
const publicUserFields = { id: true, email: true, createdAt: true } as const;

interface PublicUser {
  id: string;
  email: string;
  createdAt: Date;
}

interface Session {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

// Signs the user in, creating their account the first time. Returns only a
// refresh token, because the frontend gets its access token from refresh().
export async function loginWithGoogle({ googleId, email }: GoogleAccount): Promise<string> {
  // Matched by Google's id, not the email, which can change. Saving the email
  // each time keeps reminders going to the current address.
  const user = await prisma.user.upsert({
    where: { googleId },
    create: { googleId, email },
    update: { email },
    select: { id: true },
  });
  return startTokenFamily(user.id);
}

// Swaps a refresh token for a new pair. Each token works once, so a second use
// suggests it was copied, and the whole login it belongs to is revoked.
export async function refresh(refreshToken: string): Promise<Session> {
  const current = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(refreshToken) },
    include: { user: { select: publicUserFields } },
  });
  if (!current || current.expiresAt <= new Date()) {
    throw invalidRefreshToken();
  }

  const newRefreshToken = generateRefreshToken();
  const rotated = await prisma.$transaction(async (tx) => {
    // Checking revokedAt inside the update, not before it, means only one of
    // two simultaneous requests can match the row.
    const { count } = await tx.refreshToken.updateMany({
      where: { id: current.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      return false;
    }

    await tx.refreshToken.create({
      data: refreshTokenRow(current.userId, current.familyId, newRefreshToken),
    });
    return true;
  });

  if (!rotated) {
    // Outside the transaction, because throwing inside it would undo this.
    await revokeFamily(current.familyId);
    throw invalidRefreshToken();
  }

  return {
    user: current.user,
    accessToken: signAccessToken(current.userId),
    refreshToken: newRefreshToken,
  };
}

// Ignores unknown tokens: either way, the caller ends up logged out.
export async function logout(refreshToken: string): Promise<void> {
  const current = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(refreshToken) },
  });
  if (current) {
    await revokeFamily(current.familyId);
  }
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserFields,
  });
  // The access token can outlive the account it was issued for.
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}

// Every login starts its own family, so revoking one leaves other devices signed in.
async function startTokenFamily(userId: string): Promise<string> {
  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: refreshTokenRow(userId, randomUUID(), refreshToken),
  });
  return refreshToken;
}

function refreshTokenRow(userId: string, familyId: string, refreshToken: string) {
  return {
    userId,
    familyId,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  };
}

async function revokeFamily(familyId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// One message for every case, so it doesn't reveal that reuse was detected.
function invalidRefreshToken(): UnauthorizedError {
  return new UnauthorizedError('Invalid or expired refresh token');
}
