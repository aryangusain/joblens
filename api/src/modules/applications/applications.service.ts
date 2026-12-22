import { NotFoundError } from '../../errors';
import type { ApplicationStatus } from '../../generated/prisma/client';
import { prisma } from '../../lib/prisma';
import type { CreateApplicationInput, UpdateApplicationInput } from './applications.schemas';

// Selected explicitly so internal columns like userId stay out of responses.
const publicApplicationFields = {
  id: true,
  company: true,
  role: true,
  status: true,
  appliedAt: true,
  jobUrl: true,
  location: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicStatusEventFields = {
  id: true,
  fromStatus: true,
  toStatus: true,
  createdAt: true,
} as const;

export interface PublicApplication {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  appliedAt: Date;
  jobUrl: string | null;
  location: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicStatusEvent {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  createdAt: Date;
}

export interface ApplicationWithHistory extends PublicApplication {
  statusEvents: PublicStatusEvent[];
}

// The first history row records the starting status, so the history always
// explains how the application reached its current status.
export async function createApplication(
  userId: string,
  input: CreateApplicationInput,
): Promise<PublicApplication> {
  return prisma.$transaction(async (tx) => {
    const application = await tx.application.create({
      data: { ...input, userId },
      select: publicApplicationFields,
    });
    await tx.statusEvent.create({
      data: { applicationId: application.id, fromStatus: null, toStatus: application.status },
    });
    return application;
  });
}

export async function getApplication(
  userId: string,
  applicationId: string,
): Promise<ApplicationWithHistory> {
  // Filtering by userId too means another user's application looks missing,
  // so the response doesn't reveal that the id exists.
  const application = await prisma.application.findFirst({
    where: { id: applicationId, userId },
    select: {
      ...publicApplicationFields,
      statusEvents: {
        select: publicStatusEventFields,
        // id breaks ties between events written in the same millisecond.
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      },
    },
  });
  if (!application) {
    throw applicationNotFound();
  }
  return application;
}

// Writes a history row only when the status actually changes, in the same
// transaction, so the two can never disagree.
//
// Known limitation: two simultaneous PATCHes can both read the same old status
// and record it as fromStatus. Acceptable for a tracker one person edits.
export async function updateApplication(
  userId: string,
  applicationId: string,
  input: UpdateApplicationInput,
): Promise<PublicApplication> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.application.findFirst({
      where: { id: applicationId, userId },
      select: { status: true },
    });
    if (!current) {
      throw applicationNotFound();
    }

    const updated = await tx.application.update({
      where: { id: applicationId },
      data: input,
      select: publicApplicationFields,
    });

    if (input.status !== undefined && input.status !== current.status) {
      await tx.statusEvent.create({
        data: { applicationId, fromStatus: current.status, toStatus: input.status },
      });
    }
    return updated;
  });
}

export async function deleteApplication(userId: string, applicationId: string): Promise<void> {
  // deleteMany, because delete only accepts unique fields and can't also
  // filter by userId. Status events go with it through the cascade.
  const { count } = await prisma.application.deleteMany({
    where: { id: applicationId, userId },
  });
  if (count === 0) {
    throw applicationNotFound();
  }
}

function applicationNotFound(): NotFoundError {
  return new NotFoundError('Application not found');
}
