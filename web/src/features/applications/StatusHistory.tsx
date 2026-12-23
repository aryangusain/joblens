import { ArrowRight } from 'lucide-react';
import { formatDate } from '@/lib/formatDate';
import { StatusBadge } from './StatusBadge';
import type { StatusEvent } from './useApplications';

/** Oldest first, as the API sends them. */
export function StatusHistory({ events }: { events: StatusEvent[] }) {
  return (
    <ol aria-label="Status history" className="divide-y rounded-lg border bg-card">
      {events.map(({ id, fromStatus, toStatus, createdAt }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-2 p-4">
          <div className="flex items-center gap-2 text-sm">
            {fromStatus ? (
              <>
                <StatusBadge status={fromStatus} />
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="sr-only"> to </span>
              </>
            ) : (
              <span>Added as </span>
            )}
            <StatusBadge status={toStatus} />
          </div>
          <time dateTime={createdAt} className="text-sm text-muted-foreground">
            {formatDate(createdAt)}
          </time>
        </li>
      ))}
    </ol>
  );
}
