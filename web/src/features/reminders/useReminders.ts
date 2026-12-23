import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/apiClient';

export interface Reminder {
  id: string;
  remindAt: string;
  note: string | null;
  sentAt: string | null;
  /** Set once every attempt to send the email has failed. */
  failedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReminderBody {
  remindAt: string;
  note?: string;
}

function remindersKey(applicationId: string) {
  return ['reminders', applicationId];
}

export function useReminders(applicationId: string) {
  return useQuery({
    queryKey: remindersKey(applicationId),
    queryFn: async () => {
      const { data } = await apiRequest<{ reminders: Reminder[] }>(remindersPath(applicationId));
      return data.reminders;
    },
  });
}

export function useCreateReminder(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReminderBody) =>
      apiRequest<{ reminder: Reminder }>(remindersPath(applicationId), { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: remindersKey(applicationId) }),
  });
}

export function useDeleteReminder(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reminderId: string) =>
      apiRequest<void>(`${remindersPath(applicationId)}/${reminderId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: remindersKey(applicationId) }),
  });
}

// The id here comes from a loaded application, not from the page's URL.
function remindersPath(applicationId: string): string {
  return `/applications/${applicationId}/reminders`;
}
