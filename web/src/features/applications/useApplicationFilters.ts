import { useSearchParams } from 'react-router';
import { isApplicationStatus, type ApplicationStatus } from './applicationStatus';
import type { ApplicationFilters } from './useApplications';

// The API rejects longer searches.
export const MAX_SEARCH_CHARACTERS = 200;

// Keeps the filters in the URL, so a filtered list can be linked to and
// survives a refresh.
export function useApplicationFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  function setParam(name: string, value: string | undefined, options?: { replace: boolean }) {
    setSearchParams((params) => {
      if (value) {
        params.set(name, value);
      } else {
        params.delete(name);
      }
      return params;
    }, options);
  }

  return {
    filters: parseFilters(searchParams),
    setStatus: (status: ApplicationStatus | undefined) => setParam('status', status),
    // Replaces the history entry, so Back doesn't step through half-typed words.
    setSearch: (q: string) => setParam('q', q, { replace: true }),
    clearFilters: () => setSearchParams({}),
  };
}

// Anyone can edit the URL, so bad values are dropped rather than sent on.
function parseFilters(params: URLSearchParams): ApplicationFilters {
  const status = params.get('status');
  const q = params.get('q')?.trim().slice(0, MAX_SEARCH_CHARACTERS);
  return {
    status: isApplicationStatus(status) ? status : undefined,
    q: q || undefined,
  };
}
