import { useLocation, useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { usePageTitle } from '@/lib/usePageTitle';
import { ApplicationForm } from './ApplicationForm';
import { toFormValues, toUpdateBody } from './applicationBody';
import { ApplicationQueryState } from './ApplicationQueryState';
import { useApplication, useUpdateApplication } from './useApplications';

export function EditApplicationPage() {
  usePageTitle('Edit application');
  const { id = '' } = useParams();
  const navigate = useNavigate();
  // The list's filters, handed back to the detail page. See listPath.ts.
  const { state } = useLocation();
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
            cancelState={state}
            onSubmit={async (values, dirtyFields) => {
              const body = toUpdateBody(values, dirtyFields);
              // The API rejects an update that changes nothing.
              if (Object.keys(body).length > 0) {
                await updateApplication.mutateAsync(body);
              }
              await navigate(detailPath, { replace: true, state });
            }}
          />
        )}
      </ApplicationQueryState>
    </div>
  );
}
