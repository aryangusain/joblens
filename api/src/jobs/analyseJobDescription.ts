import {
  type AnalysisOutput,
  analysisOutputJsonSchema,
  parseAnalysisOutput,
} from '../ai/analysisSchema';
import { generateJson } from '../ai/llmClient';
import { buildAnalysisPrompt, hashAnalysisInput } from '../ai/prompts';
import { prisma } from '../lib/prisma';

export type AnalyseOutcome = 'completed' | 'invalid_output' | 'skipped';

// Stored in failure_reason. Our own codes, so no LLM text reaches the client.
export const FAILURE_INVALID_OUTPUT = 'INVALID_OUTPUT';
export const FAILURE_LLM_ERROR = 'LLM_ERROR';

// BullMQ may run a job more than once (at-least-once delivery), so this reloads
// the analysis and does nothing unless it's still waiting for a result.
export async function analyseJobDescription(analysisId: string): Promise<AnalyseOutcome> {
  const analysis = await prisma.jdAnalysis.findUnique({
    where: { id: analysisId },
    select: {
      status: true,
      jobDescription: true,
      inputHash: true,
      application: { select: { user: { select: { resumeText: true } } } },
    },
  });
  const resumeText = analysis?.application.user.resumeText;
  // Deleted since it was queued, already finished, or the resume was removed.
  if (!analysis || analysis.status !== 'PENDING' || !resumeText) {
    return 'skipped';
  }

  const output = await generateValidOutput(analysis.jobDescription, resumeText);

  // The status and hash conditions mean a slow job for an older request can't
  // overwrite the row after a re-run replaced it with new input.
  const where = { id: analysisId, status: 'PENDING' as const, inputHash: analysis.inputHash };
  if (!output) {
    await prisma.jdAnalysis.updateMany({
      where,
      data: { status: 'FAILED', failureReason: FAILURE_INVALID_OUTPUT, completedAt: new Date() },
    });
    return 'invalid_output';
  }
  await prisma.jdAnalysis.updateMany({
    where,
    data: {
      status: 'COMPLETED',
      result: output,
      completedAt: new Date(),
      // The resume may have changed since the request, and the cache must key
      // the result by the input it was really made from.
      inputHash: hashAnalysisInput(analysis.jobDescription, resumeText),
    },
  });
  return 'completed';
}

// Asks once more if the first answer fails validation, since models sometimes
// slip. A second failure is returned as null rather than thrown: retrying the
// job with backoff would only repeat the same thing.
async function generateValidOutput(
  jobDescription: string,
  resumeText: string,
): Promise<AnalysisOutput | null> {
  const prompt = buildAnalysisPrompt(jobDescription, resumeText);
  for (let attempt = 1; attempt <= 2; attempt++) {
    const raw = await generateJson({ ...prompt, jsonSchema: analysisOutputJsonSchema });
    const parsed = parseAnalysisOutput(raw);
    if (parsed.ok) {
      return parsed.data;
    }
  }
  return null;
}

// Called after the job's last attempt throws (LLM down, timeouts), so the
// analysis doesn't stay PENDING forever.
export async function markAnalysisFailed(analysisId: string): Promise<void> {
  await prisma.jdAnalysis.updateMany({
    where: { id: analysisId, status: 'PENDING' },
    data: { status: 'FAILED', failureReason: FAILURE_LLM_ERROR, completedAt: new Date() },
  });
}
