// Kept in memory only: anything in localStorage could be read by an XSS bug.
// It is lost on reload, when the refresh cookie is used to get a new one.
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}
