import { LoginTicket, OAuth2Client } from 'google-auth-library';
import { createGoogleLogin, verifyGoogleLogin } from '../src/lib/googleAuth';

const payload = {
  iss: 'https://accounts.google.com',
  aud: 'test-client-id',
  sub: 'google-ada',
  iat: 0,
  exp: 0,
  email: 'Ada@Example.com',
  email_verified: true,
};

// The library has overloads with callbacks, which confuse jest's types.
const getToken = jest.spyOn(OAuth2Client.prototype, 'getToken') as unknown as jest.Mock;
const verifyIdToken = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken') as unknown as jest.Mock;

beforeEach(() => {
  getToken.mockReset().mockResolvedValue({ tokens: { id_token: 'id-token' } });
  verifyIdToken.mockReset().mockResolvedValue(new LoginTicket('', payload));
});

describe('createGoogleLogin', () => {
  it('builds a Google URL that carries the state and a PKCE challenge', async () => {
    const login = await createGoogleLogin();

    const url = new URL(login.url);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'test-client-id',
      redirect_uri: 'http://localhost:5173/api/v1/auth/google/callback',
      response_type: 'code',
      scope: 'openid email',
      state: login.state,
      code_challenge_method: 'S256',
      code_challenge: expect.any(String),
    });
    // The verifier is the secret half, so it must not go through the browser's URL.
    expect(login.url).not.toContain(login.codeVerifier);
  });

  it('uses a new state and verifier for each login', async () => {
    const [first, second] = [await createGoogleLogin(), await createGoogleLogin()];

    expect(first.state).not.toBe(second.state);
    expect(first.codeVerifier).not.toBe(second.codeVerifier);
  });
});

describe('verifyGoogleLogin', () => {
  it('returns the Google id and lowercased email', async () => {
    await expect(verifyGoogleLogin('code', 'verifier')).resolves.toEqual({
      googleId: 'google-ada',
      email: 'ada@example.com',
    });
    expect(getToken).toHaveBeenCalledWith({ code: 'code', codeVerifier: 'verifier' });
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'id-token',
      audience: 'test-client-id',
    });
  });

  it.each([
    ['unverified', { ...payload, email_verified: false }],
    ['missing', { ...payload, email: undefined }],
  ])('rejects an account whose email is %s', async (_case, badPayload) => {
    verifyIdToken.mockResolvedValue(new LoginTicket('', badPayload));

    await expect(verifyGoogleLogin('code', 'verifier')).rejects.toThrow('no verified email');
  });

  it("keeps only Google's error code, because the library's errors hold secrets", async () => {
    getToken.mockRejectedValue(
      Object.assign(new Error('failed with secret-code'), {
        config: { data: 'client_secret=test-client-secret&code=secret-code' },
        response: { data: { error: 'invalid_grant' } },
      }),
    );

    const error = await verifyGoogleLogin('secret-code', 'verifier').catch((e: unknown) => e);

    expect(error).toEqual(new Error('Google login failed: invalid_grant'));
    expect(Object.keys(error as Error)).toEqual([]);
    expect((error as Error).cause).toBeUndefined();
  });

  it('hides the details of an invalid ID token, which can include the email', async () => {
    verifyIdToken.mockRejectedValue(new Error('Token used too late: ada@example.com'));

    await expect(verifyGoogleLogin('code', 'verifier')).rejects.toThrow(
      /^Google login failed: Error$/,
    );
  });
});
