import { NotFoundError } from '../../errors';
import type { ApplicationStatus, Prisma } from '../../generated/prisma/client';
import { prisma } from '../../lib/prisma';
import { type ApplicationCursor, encodeCursor } from './applications.cursor';
import type {
  CreateApplicationInput,
  ListApplicationsQuery,
  UpdateApplicationInput,
} from './applications.schemas';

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

export interface ApplicationPage {
  applications: PublicApplication[];
  // Null on the last page.
  nextCursor: string | null;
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

// Newest first, paginated with a cursor (keyset pagination) rather than an
// offset: each page continues from the last row seen, so rows added or deleted
// meanwhile don't cause duplicates or gaps, and later pages aren't slower.
export async function listApplications(
  userId: string,
  query: ListApplicationsQuery,
): Promise<ApplicationPage> {
  const filters: Prisma.ApplicationWhereInput[] = [{ userId }];
  if (query.status) {
    filters.push({ status: query.status });
  }
  if (query.q) {
    // ILIKE '%q%' can't use a btree index, so Postgres scans this user's rows.
    // Fine for a few hundred per user; a pg_trgm index is the fix if that grows.
    const term = escapeLikeWildcards(query.q);
    filters.push({
      OR: [
        { company: { contains: term, mode: 'insensitive' } },
        { role: { contains: term, mode: 'insensitive' } },
      ],
    });
  }
  if (query.cursor) {
    filters.push(afterCursor(query.cursor));
  }

  // One extra row tells us whether there is another page, without a COUNT.
  const rows = await prisma.application.findMany({
    where: { AND: filters },
    // id breaks ties, so rows with the same appliedAt still have a fixed order.
    orderBy: [{ appliedAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    select: publicApplicationFields,
  });

  const hasMore = rows.length > query.limit;
  const applications = hasMore ? rows.slice(0, query.limit) : rows;
  const last = applications.at(-1);
  return {
    applications,
    nextCursor: hasMore && last ? encodeCursor({ appliedAt: last.appliedAt, id: last.id }) : null,
  };
}

// Prisma passes `contains` to ILIKE without escaping, so a search for "%" would
// match everything. Backslash is Postgres's default LIKE escape character.
function escapeLikeWildcards(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

// Rows that come after the cursor in (appliedAt DESC, id DESC) order.
function afterCursor(cursor: ApplicationCursor): Prisma.ApplicationWhereInput {
  return {
    OR: [
      { appliedAt: { lt: cursor.appliedAt } },
      { appliedAt: cursor.appliedAt, id: { lt: cursor.id } },
    ],
  };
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
