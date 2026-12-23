import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDate } from '@/lib/formatDate';
import { errorResponse, jsonResponse, mockApi, renderApp, session } from '@/testUtils';
import type { Application } from './useApplications';

function application(overrides: Partial<Application>): Application {
  return {
    id: 'app-1',
    company: 'Acme',
    role: 'Backend Engineer',
    status: 'APPLIED',
    appliedAt: '2026-12-03T10:00:00.000Z',
    jobUrl: null,
    location: null,
    notes: null,
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-03T10:00:00.000Z',
    ...overrides,
  };
}

const firstRow = application({ id: 'app-1', role: 'First role' });
const secondRow = application({ id: 'app-2', role: 'Second role' });

function page(applications: Application[], nextCursor: string | null = null): Response {
  return jsonResponse(200, { data: { applications }, meta: { nextCursor } });
}

type ListHandler = Parameters<typeof mockApi>[0][string];

function openPage(url: string, list: ListHandler) {
  const api = mockApi({
    '/auth/refresh': () => jsonResponse(200, { data: session }),
    '/applications': list,
  });
  renderApp(url);
  return api;
}

// Answers with the second page when asked for it, and the first otherwise.
const twoPages: ListHandler = (_init, query) =>
  query.get('cursor') === 'page-2' ? page([secondRow]) : page([firstRow], 'page-2');

// Reports whatever is observed as being in view.
function stubEverythingInView() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      // Asynchronous, like the real one.
      observe() {
        queueMicrotask(() => act(() => this.callback([{ isIntersecting: true }])));
      }
      disconnect() {}
    },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('rows', () => {
  it('shows each application with its status and date, linked to its page', async () => {
    openPage('/applications', () =>
      page([
        application({ id: 'a', role: 'Engineer', location: 'Pune', status: 'OA' }),
        application({ id: 'b', role: 'Analyst', status: 'WISHLIST' }),
      ]),
    );

    const list = await screen.findByRole('list', { name: 'Applications' });
    const [engineer, analyst] = within(list).getAllByRole('listitem');
    const date = formatDate('2026-12-03T10:00:00.000Z');

    expect(within(engineer).getByRole('link', { name: 'Engineer' })).toHaveAttribute(
      'href',
      '/applications/a',
    );
    expect(engineer).toHaveTextContent('Acme · Pune');
    expect(engineer).toHaveTextContent(`OAApplied ${date}`);
    expect(analyst).toHaveTextContent(`WishlistAdded ${date}`);
  });
});

describe('filters', () => {
  it('sends the filters in the URL to the API', async () => {
    const api = openPage('/applications?status=OFFER&q=%20acme%20', () => page([firstRow]));

    await screen.findByText('First role');

    expect(api.queriesTo('/applications')).toEqual([{ status: 'OFFER', q: 'acme' }]);
    expect(screen.getByRole('searchbox')).toHaveValue('acme');
    expect(screen.getByRole('combobox')).toHaveTextContent('Offer');
  });

  it('ignores an unknown status in the URL', async () => {
    const api = openPage('/applications?status=NOPE', () => page([firstRow]));

    await screen.findByText('First role');

    expect(api.queriesTo('/applications')).toEqual([{}]);
    expect(screen.getByRole('combobox')).toHaveTextContent('All statuses');
  });

  it('searches once typing pauses, not on every key', async () => {
    const api = openPage('/applications', () => page([firstRow]));
    await screen.findByText('First role');

    vi.useFakeTimers();
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'a' } });
    await act(() => vi.advanceTimersByTimeAsync(200));
    fireEvent.change(input, { target: { value: 'ac' } });
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(api.queriesTo('/applications')).toEqual([{}]);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(api.queriesTo('/applications')).toEqual([{}, { q: 'ac' }]);
  });

  it('clears the filters, and the search box with them', async () => {
    openPage('/applications?q=zzz', (_init, query) => page(query.has('q') ? [] : [firstRow]));

    expect(await screen.findByText('No matching applications')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByText('First role')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });
});

describe('pagination', () => {
  it('adds the next page when the button is clicked, and hides it on the last one', async () => {
    const api = openPage('/applications?status=APPLIED', twoPages);

    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('Second role')).toBeInTheDocument();
    expect(screen.getByText('First role')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(api.queriesTo('/applications')).toEqual([
      { status: 'APPLIED' },
      { status: 'APPLIED', cursor: 'page-2' },
    ]);
  });

  it('loads the next page by itself when the button scrolls into view', async () => {
    stubEverythingInView();
    openPage('/applications', twoPages);

    expect(await screen.findByText('Second role')).toBeInTheDocument();
  });

  it('keeps the rows when a page fails, and waits for the user to try again', async () => {
    stubEverythingInView();
    let fail = true;
    const api = openPage('/applications', (init, query) =>
      query.has('cursor') && fail ? errorResponse(500, 'INTERNAL_ERROR') : twoPages(init, query),
    );

    const retry = await screen.findByRole('button', { name: 'Try again' });
    // Long enough for a retry loop to show up as extra requests.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(api.queriesTo('/applications')).toHaveLength(2);
    expect(screen.getByText('First role')).toBeInTheDocument();

    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText('Second role')).toBeInTheDocument();
  });
});

describe('nothing to show', () => {
  it('invites a new user to add an application', async () => {
    openPage('/applications', () => page([]));

    expect(await screen.findByText('No applications yet')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Add application' })[0]).toHaveAttribute(
      'href',
      '/applications/new',
    );
  });

  it('shows the error and can try again', async () => {
    const responses = [errorResponse(500, 'INTERNAL_ERROR', 'Oh no'), page([firstRow])];
    openPage('/applications', () => responses.shift()!);

    expect(await screen.findByText('Oh no')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('First role')).toBeInTheDocument();
  });
});
