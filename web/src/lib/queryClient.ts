import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './apiClient';

const MAX_RETRIES = 2;
const STALE_TIME_MS = 30_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // By default, returning to the window refetches every loaded page of a list.
      // Our own changes don't wait for this: mutations invalidate what they affect.
      staleTime: STALE_TIME_MS,
      // A 4xx is our mistake or a limit, so asking again gives the same answer.
      retry: (failureCount, error) => !isClientError(error) && failureCount < MAX_RETRIES,
    },
  },
});

function isClientError(error: Error): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}
