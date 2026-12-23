import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/apiClient';
import type { ApplicationStatus } from './applicationStatus';

export interface Application {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  appliedAt: string;
  jobUrl: string | null;
  location: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationFilters {
  status?: ApplicationStatus;
  q?: string;
}

export function useApplications(filters: ApplicationFilters) {
  return useInfiniteQuery({
    queryKey: ['applications', filters],
    queryFn: ({ pageParam }) => fetchPage(filters, pageParam),
    initialPageParam: null as string | null,
    // null on the last page, which tells TanStack Query to stop.
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    // Keeps the old rows on screen while a new filter loads, instead of
    // flashing the skeleton on every search.
    placeholderData: keepPreviousData,
  });
}

async function fetchPage({ status, q }: ApplicationFilters, cursor: string | null) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);

  const { data, meta } = await apiRequest<{ applications: Application[] }>(
    `/applications?${params}`,
  );
  return { applications: data.applications, nextCursor: meta?.nextCursor ?? null };
}
