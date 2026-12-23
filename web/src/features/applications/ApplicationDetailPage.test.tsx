import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  application,
  errorResponse,
  jsonResponse,
  mockApi,
  renderApp,
  session,
} from '@/testUtils';
import type { StatusEvent } from './useApplications';

afterEach(() => vi.unstubAllGlobals());

const statusEvents: StatusEvent[] = [
  { id: 'e1', fromStatus: null, toStatus: 'APPLIED', createdAt: '2026-12-03T10:00:00.000Z' },
  { id: 'e2', fromStatus: 'APPLIED', toStatus: 'OA', createdAt: '2026-12-05T10:00:00.000Z' },
];

const details = () =>
  jsonResponse(200, {
    data: {
      application: {
        ...application({ status: 'OA', jobUrl: 'https://example.com/job' }),
        statusEvents,
      },
    },
  });

function openPage(handler: (init: RequestInit) => Response) {
  const api = mockApi({
    '/auth/refresh': () => jsonResponse(200, { data: session }),
    '/applications': () =>
      jsonResponse(200, { data: { applications: [] }, meta: { nextCursor: null } }),
    '/applications/app-1': handler,
  });
  renderApp('/applications/app-1');
  return api;
}

describe('ApplicationDetailPage', () => {
  it('shows the details and the history, and hides empty fields', async () => {
    openPage(details);

    expect(await screen.findByRole('heading', { name: 'Backend Engineer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /example\.com/ })).toHaveAttribute(
      'href',
      'https://example.com/job',
    );
    expect(screen.queryByText('Location')).not.toBeInTheDocument();

    const history = screen.getByRole('list', { name: 'Status history' });
    const [first, second] = within(history).getAllByRole('listitem');
    expect(first).toHaveTextContent('Added as Applied');
    expect(second).toHaveTextContent('Applied to OA');
  });

  it.each([
    [404, 'NOT_FOUND'],
    [400, 'VALIDATION_ERROR'],
  ])('says so when the application does not exist (%i)', async (status, code) => {
    openPage(() => errorResponse(status, code));

    expect(await screen.findByText('Application not found')).toBeInTheDocument();
  });
});

describe('deleting', () => {
  async function openDialog() {
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    return screen.getByRole('alertdialog');
  }

  it('asks first, then returns to the list', async () => {
    const api = openPage((init) =>
      init.method === 'DELETE' ? new Response(null, { status: 204 }) : details(),
    );

    const dialog = await openDialog();
    expect(dialog).toHaveTextContent('Backend Engineer at Acme');
    expect(api.callsTo('/applications/app-1')).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    // The first load and the delete, with no refetch of what was just deleted.
    expect(api.callsTo('/applications/app-1')).toHaveLength(2);
  });

  it('stays on the page when it fails', async () => {
    openPage((init) =>
      init.method === 'DELETE' ? errorResponse(500, 'INTERNAL_ERROR', 'Oh no') : details(),
    );

    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Oh no')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});
