import { NotFoundError } from '../../errors';
import { prisma } from '../../lib/prisma';

export interface PublicResume {
  resumeText: string;
}

// The user always exists here (requireAuth checked the token), unless the
// account was deleted while the token was still valid.
export async function getResume(userId: string): Promise<PublicResume> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { resumeText: true },
  });
  if (!user?.resumeText) {
    throw new NotFoundError('Resume not found');
  }
  return { resumeText: user.resumeText };
}

// PUT replaces the whole resume, so saving the same text twice is harmless.
export async function putResume(userId: string, resumeText: string): Promise<PublicResume> {
  const { count } = await prisma.user.updateMany({
    where: { id: userId },
    data: { resumeText },
  });
  if (count === 0) {
    throw new NotFoundError('User not found');
  }
  return { resumeText };
}
