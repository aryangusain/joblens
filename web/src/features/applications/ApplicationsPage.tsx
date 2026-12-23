import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { ApplicationRow } from './ApplicationRow';
import { LoadMoreButton } from './LoadMoreButton';
import { SearchInput } from './SearchInput';
import { StatusFilter } from './StatusFilter';
import { useApplicationFilters } from './useApplicationFilters';
import { useApplications, type ApplicationFilters } from './useApplications';

const SKELETON_ROWS = 5;

export function ApplicationsPage() {
  const { filters, setStatus, setSearch, clearFilters } = useApplicationFilters();

  return (
    <div className="flex flex-col gap-6 px-4">
      <PageHeader title="Applications" action={<AddApplicationButton />} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput value={filters.q ?? ''} onSearch={setSearch} />
        <StatusFilter value={filters.status} onChange={setStatus} />
      </div>
      <ApplicationList filters={filters} onClearFilters={clearFilters} />
    </div>
  );
}

interface ApplicationListProps {
  filters: ApplicationFilters;
  onClearFilters: () => void;
}

function ApplicationList({ filters, onClearFilters }: ApplicationListProps) {
  const query = useApplications(filters);

  if (query.isPending) {
    return <ListSkeleton />;
  }

  // Only when there is nothing to show. If a later page fails, the rows already
  // loaded stay and LoadMoreButton shows the error.
  if (!query.data) {
    return (
      <Message title="Couldn't load your applications" description={query.error.message}>
        <Button size="lg" disabled={query.isFetching} onClick={() => query.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  const applications = query.data.pages.flatMap((page) => page.applications);
  if (applications.length === 0) {
    return filters.status || filters.q ? (
      <Message
        title="No matching applications"
        description="Try a different search or status."
      >
        <Button variant="outline" size="lg" onClick={onClearFilters}>
          Clear filters
        </Button>
      </Message>
    ) : (
      <Message
        title="No applications yet"
        description="Add the first job you're interested in or have applied to."
      >
        <AddApplicationButton />
      </Message>
    );
  }

  return (
    <>
      <ul
        aria-label="Applications"
        aria-busy={query.isPlaceholderData}
        className="divide-y overflow-hidden rounded-lg border bg-card transition-opacity aria-busy:opacity-60"
      >
        {applications.map((application) => (
          <ApplicationRow key={application.id} application={application} />
        ))}
      </ul>
      {query.hasNextPage && (
        <LoadMoreButton
          onLoadMore={() => void query.fetchNextPage()}
          loading={query.isFetchingNextPage}
          failed={query.isFetchNextPageError}
          // The rows belong to the previous filters, or are being refreshed.
          paused={query.isFetching && !query.isFetchingNextPage}
        />
      )}
    </>
  );
}

function AddApplicationButton() {
  return (
    <Button asChild size="lg">
      <Link to="/applications/new">
        <Plus aria-hidden="true" />
        Add application
      </Link>
    </Button>
  );
}

interface MessageProps {
  title: string;
  description: string;
  children: ReactNode;
}

function Message({ title, description, children }: MessageProps) {
  return (
    <Empty className="border border-solid bg-card py-12">
      <EmptyHeader>
        <EmptyTitle className="text-lg">
          <h2>{title}</h2>
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{children}</EmptyContent>
    </Empty>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="divide-y rounded-lg border bg-card">
      <span className="sr-only">Loading applications</span>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="flex flex-col gap-2 p-4 sm:flex-row sm:justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="flex gap-2 sm:flex-col sm:items-end">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}
