import { z } from 'zod';

// Bounds stop a misbehaving model from filling the database with huge output.
const MAX_ITEMS = 15;
const itemSchema = z.string().trim().min(1).max(200);

// What the LLM must return. Its output is untrusted, so nothing is stored
// until it has passed this schema.
export const analysisOutputSchema = z.object({
  matchScore: z.number().int().min(0).max(100),
  summary: z.string().trim().min(1).max(1000),
  matchingSkills: z.array(itemSchema).max(MAX_ITEMS),
  missingSkills: z.array(itemSchema).max(MAX_ITEMS),
  suggestions: z.array(itemSchema).max(MAX_ITEMS),
});

export type AnalysisOutput = z.infer<typeof analysisOutputSchema>;

// Sent to Gemini so it shapes its answer to match. It's a request, not a
// guarantee, which is why parseAnalysisOutput still checks the result.
export const analysisOutputJsonSchema = z.toJSONSchema(analysisOutputSchema);

export type ParseResult = { ok: true; data: AnalysisOutput } | { ok: false };

// Returns a result instead of throwing, because bad output is an expected case
// the caller handles (by asking once more), not a bug.
export function parseAnalysisOutput(raw: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  const result = analysisOutputSchema.safeParse(json);
  return result.success ? { ok: true, data: result.data } : { ok: false };
}
