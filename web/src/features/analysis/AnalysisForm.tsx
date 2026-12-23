import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Message } from '@/components/Message';
import { QueryState } from '@/components/QueryState';
import { SubmitButton } from '@/components/SubmitButton';
import { TextAreaField } from '@/components/TextAreaField';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useResume } from '@/features/resume/useResume';
import { applyApiError } from '@/lib/formErrors';
import { analysisFormSchema, type AnalysisFormValues } from '@/lib/schemas';
import { useRequestAnalysis } from './useAnalysis';

interface AnalysisFormProps {
  applicationId: string;
  /** The text of the last analysis, when running it again. */
  jobDescription?: string;
  onRequested?: () => void;
}

// An analysis needs a resume, so without one this links to where to add it.
export function AnalysisForm(props: AnalysisFormProps) {
  const query = useResume();

  return (
    <QueryState
      query={query}
      loadingLabel="Loading resume"
      skeleton={<Skeleton className="h-48 w-full" />}
      errorTitle="Couldn't load your resume"
      headingLevel="h3"
    >
      {(resume) =>
        resume ? (
          <JobDescriptionForm {...props} />
        ) : (
          <Message
            title="Add your resume first"
            description="The analysis compares the job description with your resume."
            headingLevel="h3"
          >
            <Button asChild size="lg">
              <Link to="/settings">Add resume</Link>
            </Button>
          </Message>
        )
      }
    </QueryState>
  );
}

function JobDescriptionForm({
  applicationId,
  jobDescription = '',
  onRequested,
}: AnalysisFormProps) {
  const requestAnalysis = useRequestAnalysis(applicationId);
  const form = useForm<AnalysisFormValues>({
    resolver: zodResolver(analysisFormSchema),
    defaultValues: { jobDescription },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      await requestAnalysis.mutateAsync(values.jobDescription);
      onRequested?.();
    } catch (error) {
      applyApiError(error, form);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl rounded-lg border bg-card p-4">
      <FieldGroup>
        <TextAreaField
          label="Job description"
          className="max-h-96"
          error={errors.jobDescription?.message}
          {...form.register('jobDescription')}
        />
        <SubmitButton pending={isSubmitting}>Analyse</SubmitButton>
      </FieldGroup>
    </form>
  );
}
