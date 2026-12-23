import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, nullIfNotFound } from '@/lib/apiClient';

export interface Resume {
  resumeText: string;
}

export const resumeKey = ['resume'];

/** The data is null if the user hasn't saved a resume yet. */
export function useResume() {
  return useQuery({
    queryKey: resumeKey,
    queryFn: async () => {
      const response = await nullIfNotFound(apiRequest<{ resume: Resume }>('/resume'));
      return response && response.data.resume;
    },
  });
}

export function useSaveResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Resume) => apiRequest<{ resume: Resume }>('/resume', { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: resumeKey }),
  });
}
