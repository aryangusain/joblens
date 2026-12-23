import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/features/auth/AuthProvider';
import type { Session } from '@/lib/apiClient';
import { App } from './App';

export const session: Session = {
  user: { id: 'user-1', email: 'user@example.com', createdAt: '2026-01-01T00:00:00.000Z' },
  accessToken: 'new-token',
};

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

export function errorResponse(status: number, code: string, message = code): Response {
  return jsonResponse(status, { error: { code, message } });
}

type Handler = (init: RequestInit) => Response | Promise<Response>;

// Replaces fetch with one handler per path (without /api/v1). Any other path
// fails the request, so a test can't miss an unexpected call.
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const handler = handlers[url.replace('/api/v1', '')];
    if (!handler) {
      throw new Error(`Unexpected request to ${url}`);
    }
    return handler(init);
  });
  vi.stubGlobal('fetch', fetchMock);

  return {
    callsTo: (path: string) => fetchMock.mock.calls.filter(([url]) => url === `/api/v1${path}`),
  };
}

export function renderApp(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  );
}
