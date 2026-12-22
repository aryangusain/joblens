import { generateJson } from '../src/ai/llmClient';
import { hashAnalysisInput } from '../src/ai/prompts';
import { analyseJobDescription, markAnalysisFailed } from '../src/jobs/analyseJobDescription';
import type { AnalysisStatus } from '../src/generated/prisma/client';
import { prisma } from '../src/lib/prisma';
import { resetDatabase } from './resetDatabase';

// Replaces the Gemini wrapper, so no test calls the real LLM.
jest.mock('../src/ai/llmClient');
const generateJsonMock = jest.mocked(generateJson);

const JOB_DESCRIPTION = 'Backend engineer, Node.js';
const RESUME = 'Node.js and Postgres';
const OUTPUT = {
  matchScore: 85,
  summary: 'Strong fit.',
  matchingSkills: ['Node.js'],
  missingSkills: [],
  suggestions: ['Add metrics to your project bullets.'],
};

async function createAnalysis(
  status: AnalysisStatus = 'PENDING',
  resumeText: string | null = RESUME,
) {
  const user = await prisma.user.create({
    data: { email: 'ada@example.com', passwordHash: 'fake-hash', resumeText },
  });
  const application = await prisma.application.create({
    data: { userId: user.id, company: 'Acme', role: 'Backend Engineer' },
  });
  return prisma.jdAnalysis.create({
    data: {
      applicationId: application.id,
      jobDescription: JOB_DESCRIPTION,
      inputHash: hashAnalysisInput(JOB_DESCRIPTION, RESUME),
      status,
    },
  });
}

function findAnalysis(id: string) {
  return prisma.jdAnalysis.findUniqueOrThrow({ where: { id } });
}

beforeEach(async () => {
  await resetDatabase();
  generateJsonMock.mockReset();
});
afterAll(() => prisma.$disconnect());

describe('analyseJobDescription', () => {
  it('stores a valid result', async () => {
    const analysis = await createAnalysis();
    generateJsonMock.mockResolvedValue(JSON.stringify(OUTPUT));

    const outcome = await analyseJobDescription(analysis.id);

    expect(outcome).toBe('completed');
    expect(generateJsonMock).toHaveBeenCalledTimes(1);
    const [input] = generateJsonMock.mock.calls[0] ?? [];
    expect(input?.user).toContain(`<job_description>\n${JOB_DESCRIPTION}\n</job_description>`);
    expect(input?.user).toContain(`<resume>\n${RESUME}\n</resume>`);
    expect(await findAnalysis(analysis.id)).toMatchObject({
      status: 'COMPLETED',
      result: OUTPUT,
      failureReason: null,
      completedAt: expect.any(Date),
    });
  });

  it('asks once more after invalid output', async () => {
    const analysis = await createAnalysis();
    generateJsonMock
      .mockResolvedValueOnce('not json')
      .mockResolvedValueOnce(JSON.stringify(OUTPUT));

    const outcome = await analyseJobDescription(analysis.id);

    expect(outcome).toBe('completed');
    expect(generateJsonMock).toHaveBeenCalledTimes(2);
  });

  it('marks the analysis failed after two invalid outputs, without throwing', async () => {
    const analysis = await createAnalysis();
    generateJsonMock.mockResolvedValue(JSON.stringify({ ...OUTPUT, matchScore: 900 }));

    const outcome = await analyseJobDescription(analysis.id);

    expect(outcome).toBe('invalid_output');
    expect(generateJsonMock).toHaveBeenCalledTimes(2);
    expect(await findAnalysis(analysis.id)).toMatchObject({
      status: 'FAILED',
      failureReason: 'INVALID_OUTPUT',
      result: null,
    });
  });

  it('lets LLM errors throw so the job is retried', async () => {
    const analysis = await createAnalysis();
    generateJsonMock.mockRejectedValue(new Error('timeout'));

    await expect(analyseJobDescription(analysis.id)).rejects.toThrow('timeout');
    expect((await findAnalysis(analysis.id)).status).toBe('PENDING');
  });

  it.each(['COMPLETED', 'FAILED'] as const)(
    'skips an analysis that is already %s',
    async (status) => {
      const analysis = await createAnalysis(status);

      expect(await analyseJobDescription(analysis.id)).toBe('skipped');
      expect(generateJsonMock).not.toHaveBeenCalled();
    },
  );

  it('skips an analysis that no longer exists', async () => {
    expect(await analyseJobDescription('00000000-0000-4000-8000-000000000000')).toBe('skipped');
    expect(generateJsonMock).not.toHaveBeenCalled();
  });

  it('skips when the user has removed their resume', async () => {
    const analysis = await createAnalysis('PENDING', null);

    expect(await analyseJobDescription(analysis.id)).toBe('skipped');
    expect(generateJsonMock).not.toHaveBeenCalled();
  });

  it("doesn't overwrite a row that a newer request replaced meanwhile", async () => {
    const analysis = await createAnalysis();
    generateJsonMock.mockImplementation(async () => {
      // A re-run lands while the LLM call is in flight.
      await prisma.jdAnalysis.update({
        where: { id: analysis.id },
        data: { jobDescription: 'New job', inputHash: hashAnalysisInput('New job', RESUME) },
      });
      return JSON.stringify(OUTPUT);
    });

    await analyseJobDescription(analysis.id);

    expect(await findAnalysis(analysis.id)).toMatchObject({ status: 'PENDING', result: null });
  });

  it('keys the result by the resume it was really made from', async () => {
    const analysis = await createAnalysis();
    const application = await prisma.application.findFirstOrThrow();
    await prisma.user.update({
      where: { id: application.userId },
      data: { resumeText: 'An updated resume' },
    });
    generateJsonMock.mockResolvedValue(JSON.stringify(OUTPUT));

    await analyseJobDescription(analysis.id);

    expect((await findAnalysis(analysis.id)).inputHash).toBe(
      hashAnalysisInput(JOB_DESCRIPTION, 'An updated resume'),
    );
  });
});

describe('markAnalysisFailed', () => {
  it('marks a pending analysis failed', async () => {
    const analysis = await createAnalysis();

    await markAnalysisFailed(analysis.id);

    expect(await findAnalysis(analysis.id)).toMatchObject({
      status: 'FAILED',
      failureReason: 'LLM_ERROR',
    });
  });

  it('leaves a completed analysis alone', async () => {
    const analysis = await createAnalysis('COMPLETED');

    await markAnalysisFailed(analysis.id);

    expect((await findAnalysis(analysis.id)).status).toBe('COMPLETED');
  });
});
