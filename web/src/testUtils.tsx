import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/features/auth/AuthProvider';
import type { Application } from '@/features/applications/useApplications';
import type { Session } from '@/lib/apiClient';
import { App } from './App';

export const session: Session = {
  user: { id: 'user-1', email: 'user@example.com', createdAt: '2026-01-01T00:00:00.000Z' },
  accessToken: 'new-token',
};

export function application(overrides: Partial<Application> = {}): Application {
  return {
    id: 'app-1',
    company: 'Acme',
    role: 'Backend Engineer',
    status: 'APPLIED',
    appliedAt: '2026-12-03T10:00:00.000Z',
    jobUrl: null,
    location: null,
    notes: null,
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-03T10:00:00.000Z',
    ...overrides,
  };
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

export function errorResponse(status: number, code: string, message = code): Response {
  return jsonResponse(status, { error: { code, message } });
}

type Handler = (init: RequestInit, query: URLSearchParams) => Response | Promise<Response>;

// Replaces fetch with one handler per path (without /api/v1 or the query). Any other path
// fails the request, so a test can't miss an unexpected call.
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const [path, query] = splitUrl(url);
    const handler = handlers[path];
    if (!handler) {
      throw new Error(`Unexpected request to ${url}`);
    }
    return handler(init, query);
  });
  vi.stubGlobal('fetch', fetchMock);

  return {
    callsTo: (path: string) => fetchMock.mock.calls.filter(([url]) => splitUrl(url)[0] === path),
    /** The query of each request to the path, in order. */
    queriesTo: (path: string) =>
      fetchMock.mock.calls
        .map(([url]) => splitUrl(url))
        .filter(([requestPath]) => requestPath === path)
        .map(([, query]) => Object.fromEntries(query)),
  };
}

function splitUrl(url: string): [path: string, query: URLSearchParams] {
  const { pathname, searchParams } = new URL(url, 'http://localhost');
  return [pathname.replace('/api/v1', ''), searchParams];
}

export function renderApp(path: string) {
  // No retries, which would make tests of failed requests wait for seconds.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  );
}
