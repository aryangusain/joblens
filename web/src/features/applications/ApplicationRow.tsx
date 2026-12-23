import { Link, useLocation } from 'react-router';
import { formatDate } from '@/lib/formatDate';
import type { ListState } from './listPath';
import { StatusBadge } from './StatusBadge';
import type { Application } from './useApplications';

export function ApplicationRow({ application }: { application: Application }) {
  const { id, company, role, location, status, appliedAt } = application;
  const { search } = useLocation();
  const state: ListState = { listSearch: search };

  return (
    <li className="relative flex flex-col gap-2 p-4 transition-colors hover:bg-muted sm:flex-row sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {/* The ::after covers the row, so all of it is clickable while screen
            readers still get one short link. */}
        <Link
          to={`/applications/${id}`}
          state={state}
          className="font-semibold wrap-break-word outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset"
        >
          {role}
        </Link>
        <p className="text-sm wrap-break-word text-muted-foreground">
          {location ? `${company} · ${location}` : company}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
        <StatusBadge status={status} />
        <p className="text-sm text-muted-foreground">
          {/* For a wishlist item, appliedAt is when it was added. */}
          {status === 'WISHLIST' ? 'Added' : 'Applied'}{' '}
          <time dateTime={appliedAt}>{formatDate(appliedAt)}</time>
        </p>
      </div>
    </li>
  );
}
