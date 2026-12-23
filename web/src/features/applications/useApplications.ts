import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/lib/apiClient';
import type { CreateApplicationBody, UpdateApplicationBody } from './applicationBody';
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

export interface StatusEvent {
  id: string;
  /** null for the first event, which records the starting status. */
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  createdAt: string;
}

export interface ApplicationWithHistory extends Application {
  statusEvents: StatusEvent[];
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

// Matches the list under every combination of filters.
const listsKey = ['applications'];

function applicationKey(id: string) {
  return ['application', id];
}

export function useApplication(id: string) {
  return useQuery({
    queryKey: applicationKey(id),
    queryFn: async () => {
      const { data } = await apiRequest<{ application: ApplicationWithHistory }>(
        applicationPath(id),
      );
      return data.application;
    },
  });
}

export function useCreateApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateApplicationBody) => {
      const { data } = await apiRequest<{ application: Application }>('/applications', {
        method: 'POST',
        body,
      });
      return data.application;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listsKey }),
  });
}

export function useUpdateApplication(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateApplicationBody) => patchApplication(id, body),
    // Returning the promise keeps the mutation pending until the refetch is done,
    // so the detail page opens with the new values.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKey }),
        queryClient.invalidateQueries({ queryKey: applicationKey(id) }),
      ]),
  });
}

// Optimistic: the new status shows at once, and the old one returns if saving
// fails. The history row comes with the refetch, as the server creates it.
export function useChangeStatus(id: string) {
  const queryClient = useQueryClient();
  const queryKey = applicationKey(id);

  function showStatus(status: ApplicationStatus) {
    queryClient.setQueryData<ApplicationWithHistory>(
      queryKey,
      (application) => application && { ...application, status },
    );
  }

  return useMutation({
    mutationFn: (status: ApplicationStatus) => patchApplication(id, { status }),
    onMutate: async (status) => {
      // A refetch already under way would put the old status back.
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ApplicationWithHistory>(queryKey)?.status;
      showStatus(status);
      return { previous };
    },
    onError: (error, _status, context) => {
      if (context?.previous) {
        showStatus(context.previous);
      }
      toast.error(error.message);
    },
    // Also after an error: with no response, we can't tell if it was saved.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKey }),
        queryClient.invalidateQueries({ queryKey }),
      ]),
  });
}

export function useDeleteApplication(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<void>(applicationPath(id), { method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKey }),
        // The deleted application's page is still open for a moment. Refetching
        // now would get a 404, so this only applies if the page is visited again.
        queryClient.invalidateQueries({ queryKey: applicationKey(id), refetchType: 'none' }),
      ]),
  });
}

async function patchApplication(id: string, body: UpdateApplicationBody): Promise<Application> {
  const { data } = await apiRequest<{ application: Application }>(applicationPath(id), {
    method: 'PATCH',
    body,
  });
  return data.application;
}

// The id comes from the page's URL, so it could contain anything.
function applicationPath(id: string): string {
  return `/applications/${encodeURIComponent(id)}`;
}
