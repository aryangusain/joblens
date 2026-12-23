import { useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { ApplicationForm } from './ApplicationForm';
import { toFormValues, toUpdateBody } from './applicationBody';
import { ApplicationQueryState } from './ApplicationQueryState';
import { useApplication, useUpdateApplication } from './useApplications';

export function EditApplicationPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const query = useApplication(id);
  const updateApplication = useUpdateApplication(id);
  const detailPath = `/applications/${id}`;

  return (
    <div className="flex flex-col gap-6 px-4">
      <PageHeader title="Edit application" />
      <ApplicationQueryState query={query}>
        {(application) => (
          <ApplicationForm
            defaultValues={toFormValues(application)}
            submitLabel="Save changes"
            cancelTo={detailPath}
            onSubmit={async (values, dirtyFields) => {
              const body = toUpdateBody(values, dirtyFields);
              // The API rejects an update that changes nothing.
              if (Object.keys(body).length > 0) {
                await updateApplication.mutateAsync(body);
              }
              await navigate(detailPath, { replace: true });
            }}
          />
        )}
      </ApplicationQueryState>
    </div>
  );
}
