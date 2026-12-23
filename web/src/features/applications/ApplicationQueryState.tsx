import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Message } from '@/components/Message';
import { QueryState } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/apiClient';
import type { ApplicationWithHistory } from './useApplications';

interface ApplicationQueryStateProps {
  query: UseQueryResult<ApplicationWithHistory>;
  children: (application: ApplicationWithHistory) => ReactNode;
}

// QueryState, plus a message for an application that doesn't exist.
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

  return (
    <QueryState
      query={query}
      loadingLabel="Loading application"
      skeleton={
        <>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-48 w-full" />
        </>
      }
      errorTitle="Couldn't load this application"
    >
      {children}
    </QueryState>
  );
}

// The API answers 400 when the id in the URL isn't a UUID.
function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}
