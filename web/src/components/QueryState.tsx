import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Message } from '@/components/Message';
import { Button } from '@/components/ui/button';

interface QueryStateProps<T> {
  query: UseQueryResult<T>;
  /** Read out by screen readers while the skeleton shows. */
  loadingLabel: string;
  skeleton: ReactNode;
  errorTitle: string;
  /** Use h3 inside a Section, whose own title is an h2. */
  headingLevel?: 'h2' | 'h3';
  children: (data: T) => ReactNode;
}

// Shows a query's data once it has loaded, and what is happening until then.
export function QueryState<T>({
  query,
  loadingLabel,
  skeleton,
  errorTitle,
  headingLevel,
  children,
}: QueryStateProps<T>) {
  if (query.isPending) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">{loadingLabel}</span>
        {skeleton}
      </div>
    );
  }

  // If only a refetch failed, the data already loaded stays on screen. Compared
  // with undefined because null is valid data, meaning "none yet".
  if (query.data === undefined) {
    return (
      <Message
        title={errorTitle}
        description={query.error?.message ?? ''}
        headingLevel={headingLevel}
      >
        <Button size="lg" disabled={query.isFetching} onClick={() => query.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  return children(query.data);
}
