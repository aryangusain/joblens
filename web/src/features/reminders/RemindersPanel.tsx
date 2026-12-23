import { QueryState } from '@/components/QueryState';
import { Skeleton } from '@/components/ui/skeleton';
import { ReminderForm } from './ReminderForm';
import { ReminderRow } from './ReminderRow';
import { useReminders } from './useReminders';

export function RemindersPanel({ applicationId }: { applicationId: string }) {
  const query = useReminders(applicationId);

  return (
    <>
      <ReminderForm applicationId={applicationId} />
      <QueryState
        query={query}
        loadingLabel="Loading reminders"
        skeleton={<Skeleton className="h-16 w-full" />}
        errorTitle="Couldn't load the reminders"
        headingLevel="h3"
      >
        {(reminders) =>
          reminders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reminders yet.</p>
          ) : (
            <ul aria-label="Reminders" className="divide-y rounded-lg border bg-card">
              {reminders.map((reminder) => (
                <ReminderRow key={reminder.id} applicationId={applicationId} reminder={reminder} />
              ))}
            </ul>
          )
        }
      </QueryState>
    </>
  );
}
