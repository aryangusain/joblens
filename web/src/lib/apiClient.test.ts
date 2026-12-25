import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorResponse, jsonResponse, mockApi, session } from '@/testUtils';
import { apiRequest, refreshSession, setSessionListener } from './apiClient';
import { getAccessToken, setAccessToken } from './authToken';

const onRefreshed = vi.fn();
const onExpired = vi.fn();

function authorization(init: RequestInit): string | null {
  return new Headers(init.headers).get('Authorization');
}

// Accepts only the token that a refresh hands out.
function protectedRoute(init: RequestInit): Response {
  return authorization(init) === `Bearer ${session.accessToken}`
    ? jsonResponse(200, { data: 'ok' })
    : errorResponse(401, 'UNAUTHORIZED');
}

beforeEach(() => {
  setAccessToken('expired-token');
  setSessionListener({ onRefreshed, onExpired });
});

afterEach(() => {
  setSessionListener(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('apiRequest', () => {
  it('sends JSON with the token and unwraps data and meta', async () => {
    const api = mockApi({
      '/things': () => jsonResponse(200, { data: [1], meta: { nextCursor: 'abc' } }),
    });

    const result = await apiRequest('/things', { method: 'POST', body: { a: 1 } });

    expect(result).toEqual({ data: [1], meta: { nextCursor: 'abc' } });
    const init = api.callsTo('/things')[0][1];
    expect(init).toMatchObject({ method: 'POST', body: '{"a":1}', credentials: 'include' });
    expect(authorization(init)).toBe('Bearer expired-token');
  });

  it('handles 204 No Content', async () => {
    mockApi({ '/things/1': () => new Response(null, { status: 204 }) });

    expect(await apiRequest('/things/1', { method: 'DELETE' })).toEqual({ data: undefined });
  });

  it('throws an ApiError built from the error envelope', async () => {
    const details = [{ field: 'company', message: 'Required' }];
    mockApi({
      '/things': () =>
        jsonResponse(400, { error: { code: 'VALIDATION_ERROR', message: 'Invalid', details } }),
    });

    await expect(apiRequest('/things')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Invalid',
      details,
    });
  });

  it('throws an ApiError for a response that is not JSON, and for no response', async () => {
    mockApi({
      '/html': () => new Response('<h1>Bad gateway</h1>', { status: 502 }),
      '/offline': () => Promise.reject(new TypeError('Failed to fetch')),
    });

    await expect(apiRequest('/html')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN_ERROR' });
    await expect(apiRequest('/offline')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('refresh on 401', () => {
  it('refreshes once for concurrent 401s and retries each request', async () => {
    const api = mockApi({
      '/a': protectedRoute,
      '/b': protectedRoute,
      '/auth/refresh': () => jsonResponse(200, { data: session }),
    });

    const results = await Promise.all([apiRequest('/a'), apiRequest('/b')]);

    expect(results).toEqual([{ data: 'ok' }, { data: 'ok' }]);
    expect(api.callsTo('/auth/refresh')).toHaveLength(1);
    expect(api.callsTo('/a')).toHaveLength(2);
    expect(api.callsTo('/b')).toHaveLength(2);
    expect(onRefreshed).toHaveBeenCalledExactlyOnceWith(session);
  });

  it('skips the refresh if the token changed while the request was in flight', async () => {
    const api = mockApi({
      '/slow': (init) => {
        const response = protectedRoute(init);
        setAccessToken(session.accessToken);
        return response;
      },
    });

    expect(await apiRequest('/slow')).toEqual({ data: 'ok' });
    expect(api.callsTo('/auth/refresh')).toHaveLength(0);
  });

  it('gives up if the retry is also a 401', async () => {
    const api = mockApi({
      '/a': () => errorResponse(401, 'UNAUTHORIZED'),
      '/auth/refresh': () => jsonResponse(200, { data: session }),
    });

    await expect(apiRequest('/a')).rejects.toMatchObject({ status: 401 });
    expect(api.callsTo('/a')).toHaveLength(2);
    expect(api.callsTo('/auth/refresh')).toHaveLength(1);
  });

  it('ends the session when the refresh is a 401', async () => {
    const api = mockApi({
      '/a': protectedRoute,
      '/auth/refresh': () => errorResponse(401, 'UNAUTHORIZED'),
    });

    await expect(apiRequest('/a')).rejects.toMatchObject({ status: 401 });
    expect(onExpired).toHaveBeenCalledOnce();
    expect(getAccessToken()).toBeNull();
    expect(api.callsTo('/a')).toHaveLength(1);
  });

  it.each([429, 500])('keeps the session when the refresh is a %i', async (status) => {
    mockApi({ '/a': protectedRoute, '/auth/refresh': () => errorResponse(status, 'FAILED') });

    await expect(apiRequest('/a')).rejects.toMatchObject({ status });
    expect(onExpired).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('expired-token');
  });

  it('does not refresh when an auth route is a 401', async () => {
    const api = mockApi({ '/auth/logout': () => errorResponse(401, 'UNAUTHORIZED') });

    await expect(apiRequest('/auth/logout', { method: 'POST' })).rejects.toMatchObject({
      status: 401,
    });
    expect(api.callsTo('/auth/refresh')).toHaveLength(0);
  });

  it('refreshes inside the lock shared between tabs', async () => {
    const api = mockApi({ '/auth/refresh': () => jsonResponse(200, { data: session }) });
    let runAction = () => {};
    const request = vi.spyOn(navigator.locks, 'request').mockImplementation(
      // Holds the lock request until runAction is called, like a busy tab would.
      (_name: string, action: unknown) =>
        new Promise((resolve) => {
          runAction = () => resolve((action as () => Promise<unknown>)());
        }),
    );

    const refresh = refreshSession();
    expect(request).toHaveBeenCalledWith('joblens-refresh', expect.any(Function));
    expect(api.callsTo('/auth/refresh')).toHaveLength(0);

    runAction();
    expect(await refresh).toEqual(session);
  });
});
