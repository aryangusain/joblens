import { z } from 'zod';

// About ten pages of text: enough for any resume, and it bounds the LLM prompt.
export const MAX_RESUME_CHARACTERS = 20_000;

export const putResumeSchema = z.object({
  resumeText: z.string().trim().min(1).max(MAX_RESUME_CHARACTERS),
});

export type PutResumeInput = z.infer<typeof putResumeSchema>;
