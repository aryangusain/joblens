import { z } from 'zod';

// Same bound as the resume: plenty for a real posting, and it bounds the prompt.
const MAX_JOB_DESCRIPTION_CHARACTERS = 20_000;

export const requestAnalysisSchema = z.object({
  jobDescription: z.string().trim().min(1).max(MAX_JOB_DESCRIPTION_CHARACTERS),
});

// :id is the application, as in the parent router.
export const applicationAnalysisParamsSchema = z.object({ id: z.uuid() });

export type RequestAnalysisInput = z.infer<typeof requestAnalysisSchema>;
export type ApplicationAnalysisParams = z.infer<typeof applicationAnalysisParamsSchema>;
