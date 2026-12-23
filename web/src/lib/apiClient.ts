import { getAccessToken, setAccessToken } from './authToken';

const BASE_PATH = '/api/v1';
const REFRESH_LOCK = 'joblens-refresh';

export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export interface Session {
  user: User;
  accessToken: string;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

interface ApiResponse<T> {
  data: T;
  meta?: { nextCursor: string | null };
}

interface ErrorBody {
  error?: { code: string; message: string; details?: unknown[] };
}

interface SessionListener {
  onRefreshed: (session: Session) => void;
  onExpired: () => void;
}

export class ApiError extends Error {
  constructor(
    /** The HTTP status, or 0 if no response arrived. */
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// AuthProvider registers itself here, so this file needs no React or routing.
let sessionListener: SessionListener | null = null;

export function setSessionListener(listener: SessionListener | null): void {
  sessionListener = listener;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const token = getAccessToken();
  try {
    return await send<T>(path, options, token);
  } catch (error) {
    // On /auth/* a 401 means a wrong password or a dead session, which a
    // refresh can't fix.
    if (!isUnauthorized(error) || path.startsWith('/auth/')) {
      throw error;
    }
  }

  // If the token changed while this request was in flight, another request has
  // already refreshed it.
  if (getAccessToken() === token) {
    await refreshSession();
  }
  // Not wrapped in the check above, so a second 401 can't cause a loop.
  return send<T>(path, options, getAccessToken());
}

// For things that may not exist yet, where a 404 is an answer and not a failure.
export async function nullIfNotFound<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

let refreshInProgress: Promise<Session> | null = null;

// Each refresh token works once, and reusing one signs the user out. So requests
// that fail together share one refresh, and the lock keeps other tabs waiting.
export function refreshSession(): Promise<Session> {
  refreshInProgress ??= withRefreshLock(requestNewSession).finally(() => {
    refreshInProgress = null;
  });
  return refreshInProgress;
}

// A lock shared by every tab of this site. Logout takes it too, so that it can't
// overlap a refresh.
export function withRefreshLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks.request(REFRESH_LOCK, action);
}

async function requestNewSession(): Promise<Session> {
  try {
    const { data } = await send<Session>('/auth/refresh', { method: 'POST' }, null);
    setAccessToken(data.accessToken);
    sessionListener?.onRefreshed(data);
    return data;
  } catch (error) {
    // Only a 401 means the session is over. After a 429, a 500 or a network
    // failure the refresh token may still be good.
    if (isUnauthorized(error)) {
      setAccessToken(null);
      sessionListener?.onExpired();
    }
    throw error;
  }
}

async function send<T>(
  path: string,
  { method = 'GET', body }: RequestOptions,
  token: string | null,
): Promise<ApiResponse<T>> {
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_PATH}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    // fetch only rejects when no response arrived at all.
    throw new ApiError(0, 'NETWORK_ERROR', "Couldn't reach the server. Check your connection.");
  }

  if (response.status === 204) {
    // Callers of endpoints with no body use apiRequest<void>.
    return { data: undefined as T };
  }

  const json = await readJson(response);
  if (!response.ok || json === undefined) {
    throw toApiError(response.status, json as ErrorBody | undefined);
  }
  return json as ApiResponse<T>;
}

// A proxy in front of the API can answer with HTML or an empty body.
async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function toApiError(status: number, body: ErrorBody | undefined): ApiError {
  if (!body?.error) {
    return new ApiError(status, 'UNKNOWN_ERROR', 'Something went wrong. Please try again.');
  }
  const { code, message, details } = body.error;
  return new ApiError(status, code, message, details);
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
