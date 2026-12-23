import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { SubmitButton } from '@/components/SubmitButton';
import { TextField } from '@/components/TextField';
import { FieldGroup } from '@/components/ui/field';
import { applyApiError } from '@/lib/formErrors';
import { reminderFormSchema, type ReminderFormValues } from '@/lib/schemas';
import { useCreateReminder } from './useReminders';

export function ReminderForm({ applicationId }: { applicationId: string }) {
  const createReminder = useCreateReminder(applicationId);
  const form = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderFormSchema),
    defaultValues: { remindAt: '', note: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ remindAt, note }) => {
    try {
      await createReminder.mutateAsync({
        // The input is in local time; the API needs a time zone.
        remindAt: new Date(remindAt).toISOString(),
        // The API rejects '', and undefined is left out of the JSON.
        note: note || undefined,
      });
      toast.success('Reminder added');
      form.reset();
    } catch (error) {
      applyApiError(error, form);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl rounded-lg border bg-card p-4">
      <FieldGroup>
        <TextField
          label="Remind me at"
          type="datetime-local"
          hint="We'll email you at this time."
          error={errors.remindAt?.message}
          {...form.register('remindAt')}
        />
        <TextField
          label="Note (optional)"
          error={errors.note?.message}
          {...form.register('note')}
        />
        <SubmitButton pending={isSubmitting}>Add reminder</SubmitButton>
      </FieldGroup>
    </form>
  );
}
