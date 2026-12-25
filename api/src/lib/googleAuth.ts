import { randomBytes } from 'node:crypto';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { env } from '../config/env';

const REQUEST_TIMEOUT_MS = 10_000;
const STATE_BYTES = 32;

// Built from the frontend's address, because the browser reaches the API through
// it. That way the cookies we set belong to the same origin as the app.
const redirectUri = `${env.WEB_ORIGIN}/api/v1/auth/google/callback`;

const client = new OAuth2Client({
  clientId: env.GOOGLE_CLIENT_ID,
  clientSecret: env.GOOGLE_CLIENT_SECRET,
  redirectUri,
  transporterOptions: { timeout: REQUEST_TIMEOUT_MS },
});

export interface GoogleLogin {
  url: string;
  state: string;
  codeVerifier: string;
}

export interface GoogleAccount {
  googleId: string;
  email: string;
}

// The state and code verifier must be kept until Google sends the user back:
// state shows that the reply belongs to this browser, and the verifier shows
// Google that whoever redeems the code is whoever started the login (PKCE).
export async function createGoogleLogin(): Promise<GoogleLogin> {
  const state = randomBytes(STATE_BYTES).toString('base64url');
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();

  const url = client.generateAuthUrl({
    scope: ['openid', 'email'],
    state,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
    // Otherwise Google may reuse the last account without asking, and the user
    // couldn't switch accounts after logging out.
    prompt: 'select_account',
  });
  return { url, state, codeVerifier };
}

export async function verifyGoogleLogin(
  code: string,
  codeVerifier: string,
): Promise<GoogleAccount> {
  const payload = await fetchIdTokenPayload(code, codeVerifier);
  if (!payload?.email || !payload.email_verified) {
    throw new Error('Google account has no verified email');
  }
  // sub is Google's permanent id for the account. The email can change.
  return { googleId: payload.sub, email: payload.email.toLowerCase() };
}

async function fetchIdTokenPayload(code: string, codeVerifier: string) {
  try {
    const { tokens } = await client.getToken({ code, codeVerifier });
    // Checks the signature, the expiry, and that the token was issued to us.
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token ?? '',
      audience: env.GOOGLE_CLIENT_ID,
    });
    return ticket.getPayload();
  } catch (error) {
    // The library's errors can contain the code, our client secret or the
    // user's email, and this error gets logged. Keep only the reason.
    // For the same reason, the original isn't attached as the cause.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(`Google login failed: ${failureReason(error)}`);
  }
}

// Google's own error code, such as "invalid_grant", when it sent one.
const googleErrorSchema = z.object({
  response: z.object({ data: z.object({ error: z.string() }) }),
});

function failureReason(error: unknown): string {
  const result = googleErrorSchema.safeParse(error);
  if (result.success) {
    return result.data.response.data.error;
  }
  return error instanceof Error ? error.name : 'unknown error';
}
