import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { application, errorResponse, jsonResponse, mockApi } from '@/testUtils';
import type { ApplicationStatus } from './applicationStatus';
import { useApplication, useChangeStatus } from './useApplications';

afterEach(() => vi.unstubAllGlobals());

// Holds the PATCH open until respond() is called, to see what shows meanwhile.
async function changeStatusTo(status: ApplicationStatus) {
  let savedStatus: ApplicationStatus = 'APPLIED';
  let respond: (response: Response) => void = () => {};
  mockApi({
    '/applications/app-1': (init) =>
      init.method === 'PATCH'
        ? new Promise<Response>((resolve) => (respond = resolve))
        : jsonResponse(200, {
            data: { application: { ...application({ status: savedStatus }), statusEvents: [] } },
          }),
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(
    () => ({ query: useApplication('app-1'), change: useChangeStatus('app-1') }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(result.current.query.data?.status).toBe('APPLIED'));
  act(() => result.current.change.mutate(status));

  return {
    result,
    succeed: () => {
      savedStatus = status;
      respond(jsonResponse(200, { data: { application: application({ status }) } }));
    },
    fail: () => respond(errorResponse(500, 'INTERNAL_ERROR')),
  };
}

describe('useChangeStatus', () => {
  it('shows the new status before the API has answered, and keeps it', async () => {
    const { result, succeed } = await changeStatusTo('OFFER');

    await waitFor(() => expect(result.current.query.data?.status).toBe('OFFER'));
    expect(result.current.change.isPending).toBe(true);

    succeed();
    await waitFor(() => expect(result.current.change.isSuccess).toBe(true));
    expect(result.current.query.data?.status).toBe('OFFER');
  });

  it('puts the old status back when saving fails', async () => {
    const { result, fail } = await changeStatusTo('OFFER');
    await waitFor(() => expect(result.current.query.data?.status).toBe('OFFER'));

    fail();
    await waitFor(() => expect(result.current.change.isError).toBe(true));
    expect(result.current.query.data?.status).toBe('APPLIED');
  });
});
