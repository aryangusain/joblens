import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { application, detailPageHandlers, jsonResponse, mockApi, renderApp } from '@/testUtils';

afterEach(() => vi.unstubAllGlobals());

const filteredList = '/applications?status=APPLIED&q=acme';

function openPage(url: string) {
  mockApi({
    ...detailPageHandlers,
    '/applications': () =>
      jsonResponse(200, { data: { applications: [application()] }, meta: { nextCursor: null } }),
    '/applications/app-1': (init) =>
      init.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : detailPageHandlers['/applications/app-1'](init, new URLSearchParams()),
  });
  renderApp(url);
}

async function openApplication() {
  fireEvent.click(await screen.findByRole('link', { name: 'Backend Engineer' }));
  await screen.findByRole('heading', { name: 'Backend Engineer' });
}

function backLink() {
  return screen.findByRole('link', { name: 'All applications' });
}

describe('returning to the list', () => {
  it('keeps the filters', async () => {
    openPage(filteredList);
    await openApplication();

    expect(await backLink()).toHaveAttribute('href', filteredList);
  });

  it.each(['Save changes', 'Cancel'])('keeps them through the edit page (%s)', async (name) => {
    openPage(filteredList);
    await openApplication();

    fireEvent.click(screen.getByRole('link', { name: 'Edit' }));
    fireEvent.click(await screen.findByText(name));

    expect(await backLink()).toHaveAttribute('href', filteredList);
  });

  it('keeps them after deleting', async () => {
    openPage(filteredList);
    await openApplication();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    );

    expect(await screen.findByRole('searchbox')).toHaveValue('acme');
  });

  it('opens the whole list when the application was opened directly', async () => {
    openPage('/applications/app-1');

    expect(await backLink()).toHaveAttribute('href', '/applications');
  });
});
