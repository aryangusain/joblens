import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import type { Prompt } from './prompts';

const TIMEOUT_MS = 30_000;

// The only file that knows the provider. Swapping to another LLM means
// rewriting generateJson here and nothing else.
const client = new GoogleGenAI({
  apiKey: env.GEMINI_API_KEY,
  httpOptions: {
    timeout: TIMEOUT_MS,
    // The SDK retries by itself by default. BullMQ already retries the job with
    // backoff, so retrying here too would multiply the attempts.
    retryOptions: { attempts: 1 },
  },
});

export interface GenerateJsonInput extends Prompt {
  jsonSchema: unknown;
}

// Returns the model's raw text. The caller parses and validates it, because
// the output is untrusted. Throws on network errors, timeouts and API errors.
export async function generateJson({
  system,
  user,
  jsonSchema,
}: GenerateJsonInput): Promise<string> {
  const response = await client.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: user,
    config: {
      systemInstruction: system,
      responseMimeType: 'application/json',
      responseJsonSchema: jsonSchema,
    },
  });
  // Empty when the model returned no text, e.g. a blocked response. Treated
  // like invalid output rather than an outage, so it isn't retried with backoff.
  return response.text ?? '';
}
