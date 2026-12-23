import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { SubmitButton } from '@/components/SubmitButton';
import { TextAreaField } from '@/components/TextAreaField';
import { FieldGroup } from '@/components/ui/field';
import { applyApiError } from '@/lib/formErrors';
import { resumeFormSchema, type ResumeFormValues } from '@/lib/schemas';
import { useSaveResume } from './useResume';

/** savedText is '' if there is no resume yet. */
export function ResumeForm({ savedText }: { savedText: string }) {
  const saveResume = useSaveResume();
  const form = useForm<ResumeFormValues>({
    resolver: zodResolver(resumeFormSchema),
    defaultValues: { resumeText: savedText },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      await saveResume.mutateAsync(values);
      toast.success('Resume saved');
    } catch (error) {
      applyApiError(error, form);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl rounded-lg border bg-card p-4 sm:p-6">
      <FieldGroup>
        <TextAreaField
          label="Resume text"
          className="max-h-96"
          error={errors.resumeText?.message}
          {...form.register('resumeText')}
        />
        <SubmitButton pending={isSubmitting}>Save resume</SubmitButton>
      </FieldGroup>
    </form>
  );
}
