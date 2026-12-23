import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { application, jsonResponse, mockApi, renderApp, session } from '@/testUtils';

afterEach(() => vi.unstubAllGlobals());

function openForm() {
  let saved = { ...application({ location: 'Pune' }), statusEvents: [] };
  const api = mockApi({
    '/auth/refresh': () => jsonResponse(200, { data: session }),
    '/applications/app-1': (init) => {
      if (init.method === 'PATCH') {
        saved = { ...saved, ...JSON.parse(init.body as string) };
      }
      return jsonResponse(200, { data: { application: saved } });
    },
  });
  renderApp('/applications/app-1/edit');

  return {
    patches: () =>
      api
        .callsTo('/applications/app-1')
        .filter(([, init]) => init.method === 'PATCH')
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}

describe('EditApplicationPage', () => {
  it('starts with the saved values, without the status', async () => {
    openForm();

    expect(await screen.findByLabelText('Company')).toHaveValue('Acme');
    expect(screen.getByLabelText('Location (optional)')).toHaveValue('Pune');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('sends only what changed, then shows the updated application', async () => {
    const { patches } = openForm();

    fireEvent.change(await screen.findByLabelText('Role'), { target: { value: 'Analyst' } });
    fireEvent.change(screen.getByLabelText('Location (optional)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'Analyst' })).toBeInTheDocument();
    expect(patches()).toEqual([{ role: 'Analyst', location: null }]);
  });

  it('sends nothing when nothing changed', async () => {
    const { patches } = openForm();

    fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'Backend Engineer' })).toBeInTheDocument();
    expect(patches()).toEqual([]);
  });
});
