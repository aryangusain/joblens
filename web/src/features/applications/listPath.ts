import type { Location } from 'react-router';

/** Passed from page to page in router state, so the list can be reopened as it was. */
export interface ListState {
  /** The list's query string, for example "?status=OFFER". */
  listSearch: string;
}

/** The applications list with the filters the user left it with, if known. */
export function listPath(state: Location['state']): string {
  // No state if the page was opened directly, for example from a bookmark.
  const { listSearch = '' } = (state ?? {}) as Partial<ListState>;
  return `/applications${listSearch}`;
}
