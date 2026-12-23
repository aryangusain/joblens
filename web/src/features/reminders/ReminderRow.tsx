import { Trash2 } from 'lucide-react';
import type { RefObject } from 'react';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/formatDate';
import { useDeleteReminder, type Reminder } from './useReminders';

interface ReminderRowProps {
  applicationId: string;
  reminder: Reminder;
  /** Gets focus once this row is deleted. */
  panelRef: RefObject<HTMLElement | null>;
}

export function ReminderRow({ applicationId, reminder, panelRef }: ReminderRowProps) {
  const { id, remindAt, note } = reminder;
  const deleteReminder = useDeleteReminder(applicationId);
  const time = formatDateTime(remindAt);

  async function confirmDelete() {
    await deleteReminder.mutateAsync(id);
    toast.success('Reminder deleted');
  }

  return (
    <li className="flex items-center justify-between gap-4 p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <time dateTime={remindAt}>{time}</time>
          <ReminderBadge reminder={reminder} />
        </div>
        {note && <p className="text-sm wrap-anywhere text-muted-foreground">{note}</p>}
      </div>
      <ConfirmDeleteDialog
        trigger={
          <Button variant="outline" size="icon-lg" aria-label={`Delete reminder for ${time}`}>
            <Trash2 aria-hidden="true" />
          </Button>
        }
        title="Delete this reminder?"
        description={
          reminder.sentAt
            ? `The reminder for ${time} was already sent. It will be removed from this list.`
            : `You won't get an email for ${time}.`
        }
        isPending={deleteReminder.isPending}
        onConfirm={confirmDelete}
        focusAfterDelete={panelRef}
      />
    </li>
  );
}

function ReminderBadge({ reminder }: { reminder: Reminder }) {
  if (reminder.sentAt) {
    return <Badge variant="secondary">Sent</Badge>;
  }
  if (reminder.failedAt) {
    return (
      <Badge className="bg-status-rejected text-status-rejected-foreground">Failed to send</Badge>
    );
  }
  return <Badge variant="outline">Scheduled</Badge>;
}
