import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { usePageTitle } from '@/lib/usePageTitle';
import { ApplicationForm } from './ApplicationForm';
import { emptyFormValues, toCreateBody } from './applicationBody';
import { useCreateApplication } from './useApplications';

export function NewApplicationPage() {
  usePageTitle('Add application');
  const navigate = useNavigate();
  const createApplication = useCreateApplication();

  return (
    <div className="flex flex-col gap-6 px-4">
      <PageHeader title="Add application" />
      <ApplicationForm
        defaultValues={emptyFormValues()}
        submitLabel="Add application"
        cancelTo="/applications"
        showStatus
        onSubmit={async (values) => {
          const application = await createApplication.mutateAsync(toCreateBody(values));
          // Replaces the form in the history, so Back goes to the list.
          await navigate(`/applications/${application.id}`, { replace: true });
        }}
      />
    </div>
  );
}
