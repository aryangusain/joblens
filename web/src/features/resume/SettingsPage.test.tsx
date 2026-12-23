import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorResponse, jsonResponse, mockApi, renderApp, session } from '@/testUtils';

afterEach(() => vi.unstubAllGlobals());

function openSettings(savedText: string | null) {
  let resumeText = savedText;
  const api = mockApi({
    '/auth/refresh': () => jsonResponse(200, { data: session }),
    '/resume': (init) => {
      if (init.method === 'PUT') {
        resumeText = JSON.parse(init.body as string).resumeText;
      }
      return resumeText === null
        ? errorResponse(404, 'NOT_FOUND')
        : jsonResponse(200, { data: { resume: { resumeText } } });
    },
  });
  renderApp('/settings');
  return {
    puts: () =>
      api
        .callsTo('/resume')
        .filter(([, init]) => init.method === 'PUT')
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}

function save() {
  fireEvent.click(screen.getByRole('button', { name: 'Save resume' }));
}

describe('SettingsPage', () => {
  it('starts with the saved resume', async () => {
    openSettings('Node.js developer');

    expect(await screen.findByLabelText('Resume text')).toHaveValue('Node.js developer');
  });

  it('starts empty when there is no resume, and saves one', async () => {
    const { puts } = openSettings(null);

    const input = await screen.findByLabelText('Resume text');
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: ' My resume ' } });
    save();

    expect(await screen.findByText('Resume saved')).toBeInTheDocument();
    expect(puts()).toEqual([{ resumeText: 'My resume' }]);
  });

  it('rejects blank text without sending it', async () => {
    const { puts } = openSettings(null);

    fireEvent.change(await screen.findByLabelText('Resume text'), { target: { value: '   ' } });
    save();

    expect(await screen.findByText('Paste your resume')).toBeInTheDocument();
    expect(puts()).toEqual([]);
  });
});
