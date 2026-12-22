import { z } from 'zod';

// Where the next page starts: the sort key of the last row on this page.
export interface ApplicationCursor {
  appliedAt: Date;
  id: string;
}

// The client could send anything back, so the decoded value is checked, not trusted.
const cursorPayloadSchema = z.object({
  appliedAt: z.iso.datetime(),
  id: z.uuid(),
});

// Opaque to the client (base64url JSON), so the cursor's contents can change
// later without breaking anyone, and it's safe to put in a URL as-is.
export function encodeCursor(cursor: ApplicationCursor): string {
  const payload = { appliedAt: cursor.appliedAt.toISOString(), id: cursor.id };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

// Returns null for anything that isn't a cursor this API made.
export function decodeCursor(value: string): ApplicationCursor | null {
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const result = cursorPayloadSchema.safeParse(payload);
  if (!result.success) {
    return null;
  }
  return { appliedAt: new Date(result.data.appliedAt), id: result.data.id };
}
