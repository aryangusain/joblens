import { ArrowLeft, ExternalLink, Pencil } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/Section';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AnalysisPanel } from '@/features/analysis/AnalysisPanel';
import { RemindersPanel } from '@/features/reminders/RemindersPanel';
import { formatDate } from '@/lib/formatDate';
import { usePageTitle } from '@/lib/usePageTitle';
import { ApplicationQueryState } from './ApplicationQueryState';
import { DeleteApplicationButton } from './DeleteApplicationButton';
import { listPath } from './listPath';
import { StatusHistory } from './StatusHistory';
import { StatusSelect } from './StatusSelect';
import { useApplication, useChangeStatus, type ApplicationWithHistory } from './useApplications';

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const { state } = useLocation();
  const query = useApplication(id);
  usePageTitle(query.data ? `${query.data.role} at ${query.data.company}` : 'Application');

  return (
    <div className="flex flex-col gap-6 px-4">
      <Link
        to={listPath(state)}
        className="flex w-fit items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All applications
      </Link>
      <ApplicationQueryState query={query}>
        {(application) => <ApplicationDetails application={application} />}
      </ApplicationQueryState>
    </div>
  );
}

function ApplicationDetails({ application }: { application: ApplicationWithHistory }) {
  const { id, company, role, status, appliedAt, location, jobUrl, notes } = application;
  const statusId = useId();
  const { state } = useLocation();
  const changeStatus = useChangeStatus(id);

  return (
    <>
      <PageHeader
        title={role}
        subtitle={company}
        action={
          <div className="flex gap-2">
            <Button asChild variant="outline" size="lg">
              <Link to={`/applications/${id}/edit`} state={state}>
                <Pencil aria-hidden="true" />
                Edit
              </Link>
            </Button>
            <DeleteApplicationButton application={application} />
          </div>
        }
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor={statusId}>Status</Label>
        <StatusSelect
          id={statusId}
          value={status}
          onChange={(next) => changeStatus.mutate(next)}
          // One change at a time, so a failed one can't undo a later one.
          disabled={changeStatus.isPending}
        />
      </div>

      <Section title="Details">
        <dl className="flex flex-col gap-4 rounded-lg border bg-card p-4">
          <Detail label={status === 'WISHLIST' ? 'Date added' : 'Date applied'}>
            <time dateTime={appliedAt}>{formatDate(appliedAt)}</time>
          </Detail>
          {location && <Detail label="Location">{location}</Detail>}
          {jobUrl && (
            <Detail label="Job link">
              <a
                href={jobUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-sm text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {jobUrl}
                <ExternalLink className="ml-1 inline size-4" aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Detail>
          )}
          {notes && (
            <Detail label="Notes">
              <span className="whitespace-pre-wrap">{notes}</span>
            </Detail>
          )}
        </dl>
      </Section>

      <Section title="Status history">
        <StatusHistory events={application.statusEvents} />
      </Section>

      <Section title="Reminders">
        <RemindersPanel applicationId={id} />
      </Section>

      <Section title="Job description analysis">
        <AnalysisPanel applicationId={id} />
      </Section>
    </>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}
