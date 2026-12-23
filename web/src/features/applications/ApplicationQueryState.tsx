import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Message } from '@/components/Message';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/apiClient';
import type { ApplicationWithHistory } from './useApplications';

interface ApplicationQueryStateProps {
  query: UseQueryResult<ApplicationWithHistory>;
  children: (application: ApplicationWithHistory) => ReactNode;
}

// Shows the application once it has loaded, and what is happening until then.
export function ApplicationQueryState({ query, children }: ApplicationQueryStateProps) {
  // Checked first, because an application deleted elsewhere may still be cached.
  if (isNotFound(query.error)) {
    return (
      <Message
        title="Application not found"
        description="It may have been deleted, or the link may be wrong."
      >
        <Button asChild size="lg">
          <Link to="/applications">Go to your applications</Link>
        </Button>
      </Message>
    );
  }

  if (query.isPending) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Loading application</span>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  // If only a refetch failed, the data already loaded stays on screen.
  if (!query.data) {
    return (
      <Message title="Couldn't load this application" description={query.error.message}>
        <Button size="lg" disabled={query.isFetching} onClick={() => query.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  return children(query.data);
}

// The API answers 400 when the id in the URL isn't a UUID.
function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}
