import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resumeKey } from '@/features/resume/useResume';
import { apiRequest, nullIfNotFound } from '@/lib/apiClient';

const POLL_INTERVAL_MS = 2000;
// The same as STALE_PENDING_MS in the API, which allows a new request after this.
const TIMEOUT_MS = 5 * 60 * 1000;

export interface AnalysisResult {
  matchScore: number;
  summary: string;
  matchingSkills: string[];
  missingSkills: string[];
  suggestions: string[];
}

interface AnalysisFields {
  id: string;
  jobDescription: string;
  requestedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Split by status, so a result can only be read once there is one.
export type Analysis = AnalysisFields &
  (
    | { status: 'PENDING'; result: null; failureReason: null }
    | { status: 'COMPLETED'; result: AnalysisResult; failureReason: null }
    | { status: 'FAILED'; result: null; failureReason: string }
  );

function analysisKey(applicationId: string) {
  return ['analysis', applicationId];
}

/** The data is null if no analysis has been run for this application. */
export function useAnalysis(applicationId: string) {
  return useQuery({
    queryKey: analysisKey(applicationId),
    queryFn: async () => {
      const response = await nullIfNotFound(
        apiRequest<{ analysis: Analysis }>(analysisPath(applicationId)),
      );
      if (!response) {
        return null;
      }
      const { analysis } = response.data;
      return { ...analysis, timedOut: hasTimedOut(analysis) };
    },
    refetchInterval: ({ state: { data } }) =>
      data?.status === 'PENDING' && !data.timedOut ? POLL_INTERVAL_MS : false,
  });
}

// If its job was lost, an analysis stays PENDING for good. Without this, the page
// would poll for good too.
function hasTimedOut({ status, requestedAt }: Analysis): boolean {
  return status === 'PENDING' && Date.now() - new Date(requestedAt).getTime() >= TIMEOUT_MS;
}

export function useRequestAnalysis(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobDescription: string) =>
      apiRequest<{ analysis: Analysis }>(analysisPath(applicationId), {
        method: 'POST',
        body: { jobDescription },
      }),
    // Refetching shows a cached result, or a pending one, which starts the polling.
    // Also after an error: a 409 means there is no resume or an analysis is already
    // running, so what we have cached is out of date.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: analysisKey(applicationId) }),
        queryClient.invalidateQueries({ queryKey: resumeKey }),
      ]),
  });
}

// The id here comes from a loaded application, not from the page's URL.
function analysisPath(applicationId: string): string {
  return `/applications/${applicationId}/analysis`;
}
