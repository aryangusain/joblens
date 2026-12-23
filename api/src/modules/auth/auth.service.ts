import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { ConflictError, UnauthorizedError } from '../../errors';
import { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../lib/prisma';
import type { Credentials } from './auth.schemas';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './auth.tokens';

const BCRYPT_COST = 12;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Compared against when the email is unknown, so that login takes as long as it
// does for a real user and timing doesn't reveal which emails exist.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('no-user-has-this-password', BCRYPT_COST);

// Selected explicitly so the password hash can't end up in a response.
const publicUserFields = { id: true, email: true, createdAt: true } as const;

interface PublicUser {
  id: string;
  email: string;
  createdAt: Date;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface Session extends TokenPair {
  user: PublicUser;
}

export async function signup({ email, password }: Credentials): Promise<Session> {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = await createUser(email, passwordHash);
  const tokens = await startTokenFamily(user.id);
  return { user, ...tokens };
}

export async function login({ email, password }: Credentials): Promise<Session> {
  const user = await prisma.user.findUnique({ where: { email } });

  const passwordMatches = await bcrypt.compare(
    password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!user || !passwordMatches) {
    throw new UnauthorizedError('Invalid credentials');
  }

  const tokens = await startTokenFamily(user.id);
  return {
    user: { id: user.id, email: user.email, createdAt: user.createdAt },
    ...tokens,
  };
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

async function createUser(email: string, passwordHash: string): Promise<PublicUser> {
  try {
    return await prisma.user.create({
      data: { email, passwordHash },
      select: publicUserFields,
    });
  } catch (error) {
    // Relying on the unique constraint avoids the race in "check, then insert".
    if (isUniqueViolation(error)) {
      throw new ConflictError('Email is already registered');
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

// Every login starts its own family, so revoking one leaves other devices signed in.
async function startTokenFamily(userId: string): Promise<TokenPair> {
  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: refreshTokenRow(userId, randomUUID(), refreshToken),
  });
  return { accessToken: signAccessToken(userId), refreshToken };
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
