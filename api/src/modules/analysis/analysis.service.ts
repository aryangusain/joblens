import { hashAnalysisInput } from '../../ai/prompts';
import { ConflictError, NotFoundError, TooManyRequestsError } from '../../errors';
import { type AnalysisStatus, Prisma } from '../../generated/prisma/client';
import { enqueueAnalysis } from '../../jobs/analysisQueue';
import { prisma } from '../../lib/prisma';

const DAILY_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
// Longer than a job can take with all its retries (3 attempts of up to 30 s,
// plus 30 s of backoff). A PENDING row older than this lost its job, for
// example to a Redis outage, so a new request may replace it.
const STALE_PENDING_MS = 5 * 60 * 1000;

// Selected explicitly so applicationId and inputHash stay out of responses.
const publicAnalysisFields = {
  id: true,
  status: true,
  jobDescription: true,
  result: true,
  failureReason: true,
  requestedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface PublicAnalysis {
  id: string;
  status: AnalysisStatus;
  jobDescription: string;
  result: Prisma.JsonValue;
  failureReason: string | null;
  requestedAt: Date;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RequestAnalysisResult {
  analysis: PublicAnalysis;
  // False when a cached result was reused and nothing was queued.
  queued: boolean;
}

// Saves the request and queues it for the worker; the LLM is never called here.
export async function requestAnalysis(
  userId: string,
  applicationId: string,
  jobDescription: string,
): Promise<RequestAnalysisResult> {
  const application = await prisma.application.findFirst({
    where: { id: applicationId, userId },
    select: {
      analysis: { select: { status: true, requestedAt: true } },
      user: { select: { resumeText: true } },
    },
  });
  if (!application) {
    throw new NotFoundError('Application not found');
  }
  const { resumeText } = application.user;
  if (!resumeText) {
    throw new ConflictError('Add your resume before running an analysis');
  }
  if (application.analysis && isInProgress(application.analysis)) {
    throw new ConflictError('An analysis is already in progress for this application');
  }

  const inputHash = hashAnalysisInput(jobDescription, resumeText);
  const now = new Date();

  const cachedResult = await findCachedResult(userId, inputHash);
  if (cachedResult !== null) {
    // Free to serve, so it doesn't count towards the daily limit.
    const fields = {
      jobDescription,
      inputHash,
      status: 'COMPLETED' as const,
      result: cachedResult,
      failureReason: null,
      requestedAt: now,
      completedAt: now,
    };
    const analysis = await prisma.jdAnalysis.upsert({
      where: { applicationId },
      create: { applicationId, ...fields },
      update: fields,
      select: publicAnalysisFields,
    });
    return { analysis, queued: false };
  }

  await assertUnderDailyLimit(userId, now);

  const fields = {
    jobDescription,
    inputHash,
    status: 'PENDING' as const,
    // A re-run starts clean: the previous result no longer matches the input.
    result: Prisma.DbNull,
    failureReason: null,
    requestedAt: now,
    completedAt: null,
  };
  // Together, so a request is only counted if its analysis was saved.
  const [, analysis] = await prisma.$transaction([
    prisma.analysisRequest.create({ data: { userId, createdAt: now } }),
    prisma.jdAnalysis.upsert({
      where: { applicationId },
      create: { applicationId, ...fields },
      update: fields,
      select: publicAnalysisFields,
    }),
  ]);

  // After the commit, so the worker can't pick up a job for a row it can't
  // see yet. If queuing fails, the row is stale after STALE_PENDING_MS and
  // can be requested again.
  await enqueueAnalysis(analysis.id);
  return { analysis, queued: true };
}

export async function getAnalysis(userId: string, applicationId: string): Promise<PublicAnalysis> {
  // One query checks ownership too: another user's application looks missing.
  const analysis = await prisma.jdAnalysis.findFirst({
    where: { applicationId, application: { userId } },
    select: publicAnalysisFields,
  });
  if (!analysis) {
    throw new NotFoundError('Analysis not found');
  }
  return analysis;
}

function isInProgress(analysis: { status: AnalysisStatus; requestedAt: Date }): boolean {
  return (
    analysis.status === 'PENDING' && Date.now() - analysis.requestedAt.getTime() < STALE_PENDING_MS
  );
}

// Only the user's own analyses: equal hashes mean equal text, but reusing
// another user's row would still be reading their data.
async function findCachedResult(
  userId: string,
  inputHash: string,
): Promise<Prisma.InputJsonValue | null> {
  const cached = await prisma.jdAnalysis.findFirst({
    where: { inputHash, status: 'COMPLETED', application: { userId } },
    select: { result: true },
  });
  // A COMPLETED row always has a result object, so the cast only drops null
  // from the type.
  return (cached?.result ?? null) as Prisma.InputJsonValue | null;
}

// A rolling 24 hours rather than a calendar day, so there's no time zone to
// pick and no burst allowed at midnight.
async function assertUnderDailyLimit(userId: string, now: Date): Promise<void> {
  const requestsToday = await prisma.analysisRequest.count({
    where: { userId, createdAt: { gt: new Date(now.getTime() - DAY_MS) } },
  });
  if (requestsToday >= DAILY_LIMIT) {
    throw new TooManyRequestsError(`You can run ${DAILY_LIMIT} analyses per 24 hours`);
  }
}
