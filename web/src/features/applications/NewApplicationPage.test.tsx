import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { application, jsonResponse, mockApi, renderApp, session } from '@/testUtils';

afterEach(() => vi.unstubAllGlobals());

function openForm(create: () => Response) {
  const api = mockApi({
    '/auth/refresh': () => jsonResponse(200, { data: session }),
    '/applications': create,
    '/applications/app-1': () =>
      jsonResponse(200, { data: { application: { ...application(), statusEvents: [] } } }),
  });
  renderApp('/applications/new');
  return api;
}

async function fill(label: string, value: string) {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Add application' }));
}

describe('NewApplicationPage', () => {
  it('shows what is missing or wrong without sending anything', async () => {
    const api = openForm(() => jsonResponse(500, {}));

    await fill('Job link (optional)', 'example.com/job');
    submit();

    expect(await screen.findByText('Enter the company')).toBeInTheDocument();
    expect(screen.getByText('Enter the role')).toBeInTheDocument();
    expect(screen.getByText('Enter a full link, starting with https://')).toBeInTheDocument();
    expect(api.callsTo('/applications')).toHaveLength(0);
  });

  it('creates the application and opens its page', async () => {
    const api = openForm(() => jsonResponse(201, { data: { application: application() } }));

    await fill('Company', ' Acme ');
    await fill('Role', 'Backend Engineer');
    await fill('Date applied', '2026-01-15');
    submit();

    expect(await screen.findByRole('heading', { name: 'Backend Engineer' })).toBeInTheDocument();
    const [[, init]] = api.callsTo('/applications');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      company: 'Acme',
      role: 'Backend Engineer',
      status: 'APPLIED',
      appliedAt: new Date(2026, 0, 15, 12).toISOString(),
    });
  });

  it("shows the API's validation errors beside their fields", async () => {
    openForm(() =>
      jsonResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request',
          details: [{ field: 'company', message: 'Not that company' }],
        },
      }),
    );

    await fill('Company', 'Acme');
    await fill('Role', 'Engineer');
    submit();

    expect(await screen.findByText('Not that company')).toBeInTheDocument();
    expect(screen.getByLabelText('Company')).toHaveAttribute('aria-invalid', 'true');
  });
});
