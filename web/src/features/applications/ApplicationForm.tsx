import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { SubmitButton } from '@/components/SubmitButton';
import { TextAreaField } from '@/components/TextAreaField';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { applyApiError } from '@/lib/formErrors';
import { applicationFormSchema, type ApplicationFormValues } from '@/lib/schemas';
import type { DirtyFields } from './applicationBody';
import { StatusSelect } from './StatusSelect';

interface ApplicationFormProps {
  defaultValues: ApplicationFormValues;
  submitLabel: string;
  cancelTo: string;
  /** Router state for the page that Cancel opens. */
  cancelState?: unknown;
  /** Only for a new application; later changes are made on its detail page. */
  showStatus?: boolean;
  /** Saves and moves on. If it throws, the form shows the error. */
  onSubmit: (values: ApplicationFormValues, dirtyFields: DirtyFields) => Promise<void>;
}

export function ApplicationForm({
  defaultValues,
  submitLabel,
  cancelTo,
  cancelState,
  showStatus = false,
  onSubmit,
}: ApplicationFormProps) {
  const statusId = useId();
  const form = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
    defaultValues,
  });
  // React Hook Form only tracks the parts of formState that are read while rendering.
  const { errors, isSubmitting, dirtyFields } = form.formState;
  const status = useWatch({ control: form.control, name: 'status' });

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values, dirtyFields);
    } catch (error) {
      applyApiError(error, form);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl rounded-lg border bg-card p-4 sm:p-6">
      <FieldGroup>
        <TextField label="Company" error={errors.company?.message} {...form.register('company')} />
        <TextField label="Role" error={errors.role?.message} {...form.register('role')} />
        {showStatus && (
          <Field>
            <FieldLabel htmlFor={statusId}>Status</FieldLabel>
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <StatusSelect id={statusId} value={field.value} onChange={field.onChange} />
              )}
            />
          </Field>
        )}
        <TextField
          label={status === 'WISHLIST' ? 'Date added' : 'Date applied'}
          type="date"
          error={errors.appliedAt?.message}
          {...form.register('appliedAt')}
        />
        <TextField
          label="Location (optional)"
          error={errors.location?.message}
          {...form.register('location')}
        />
        <TextField
          label="Job link (optional)"
          type="url"
          placeholder="https://"
          error={errors.jobUrl?.message}
          {...form.register('jobUrl')}
        />
        <TextAreaField
          label="Notes (optional)"
          error={errors.notes?.message}
          {...form.register('notes')}
        />
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <SubmitButton pending={isSubmitting}>{submitLabel}</SubmitButton>
          <Button asChild variant="outline" className="h-10">
            <Link to={cancelTo} state={cancelState} replace>
              Cancel
            </Link>
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
