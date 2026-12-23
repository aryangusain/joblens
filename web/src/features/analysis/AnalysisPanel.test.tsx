import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  completedAnalysis,
  detailPageHandlers,
  errorResponse,
  failedAnalysis,
  jsonResponse,
  mockApi,
  pendingAnalysis,
  renderApp,
} from '@/testUtils';
import type { Analysis } from './useAnalysis';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const path = '/applications/app-1/analysis';

interface Server {
  analysis: Analysis | null;
  hasResume: boolean;
  /** Answers the POST, and may change the server's data first. */
  onRequest: (server: Server) => Response;
}

function openPage(overrides: Partial<Server>) {
  const server: Server = {
    analysis: null,
    hasResume: true,
    onRequest: () => errorResponse(500, 'INTERNAL_ERROR'),
    ...overrides,
  };
  const api = mockApi({
    ...detailPageHandlers,
    '/resume': () =>
      server.hasResume
        ? jsonResponse(200, { data: { resume: { resumeText: 'My resume' } } })
        : errorResponse(404, 'NOT_FOUND'),
    [path]: (init) => {
      if (init.method === 'POST') {
        return server.onRequest(server);
      }
      return server.analysis
        ? jsonResponse(200, { data: { analysis: server.analysis } })
        : errorResponse(404, 'NOT_FOUND');
    },
  });
  renderApp('/applications/app-1');
  return { server, requests: () => api.callsTo(path).length };
}

async function analyse(jobDescription: string) {
  fireEvent.change(await screen.findByLabelText('Job description'), {
    target: { value: jobDescription },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
}

describe('AnalysisPanel', () => {
  it('links to the settings when there is no resume', async () => {
    openPage({ hasResume: false });

    expect(await screen.findByRole('link', { name: 'Add resume' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.queryByLabelText('Job description')).not.toBeInTheDocument();
  });

  it('polls until the analysis is complete, then stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { server, requests } = openPage({
      onRequest: (server) => {
        server.analysis = pendingAnalysis();
        return jsonResponse(202, { data: { analysis: server.analysis } });
      },
    });

    await analyse('We need Node.js');
    expect(await screen.findByText(/^Analysing/)).toBeInTheDocument();

    const before = requests();
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(requests()).toBeGreaterThanOrEqual(before + 2);

    server.analysis = completedAnalysis();
    await act(() => vi.advanceTimersByTimeAsync(2100));
    expect(screen.getByText('72 / 100')).toBeInTheDocument();
    expect(screen.getByText('Kubernetes')).toBeInTheDocument();

    const after = requests();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(requests()).toBe(after);
  });

  it('shows a cached result at once, and closes the form of a re-run', async () => {
    openPage({
      analysis: completedAnalysis(),
      onRequest: () => jsonResponse(200, { data: { analysis: completedAnalysis() } }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Analyse again' }));
    expect(await screen.findByLabelText('Job description')).toHaveValue('We need Node.js');
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(await screen.findByRole('button', { name: 'Analyse again' })).toBeInTheDocument();
    expect(screen.getByText('72 / 100')).toBeInTheDocument();
  });

  it('switches to the running analysis on a 409', async () => {
    openPage({
      onRequest: (server) => {
        server.analysis = pendingAnalysis();
        return errorResponse(409, 'CONFLICT', 'Already in progress');
      },
    });

    await analyse('We need Node.js');

    expect(await screen.findByText(/^Analysing/)).toBeInTheDocument();
    expect(await screen.findByText('Already in progress')).toBeInTheDocument();
  });

  it('switches to the settings link on a 409 for a missing resume', async () => {
    openPage({
      onRequest: (server) => {
        server.hasResume = false;
        return errorResponse(409, 'CONFLICT', 'Add your resume');
      },
    });

    await analyse('We need Node.js');

    expect(await screen.findByRole('link', { name: 'Add resume' })).toBeInTheDocument();
  });

  it('shows the daily limit message and keeps the text', async () => {
    openPage({ onRequest: () => errorResponse(429, 'RATE_LIMITED', 'Only 10 per 24 hours') });

    await analyse('We need Node.js');

    expect(await screen.findByText('Only 10 per 24 hours')).toBeInTheDocument();
    expect(screen.getByLabelText('Job description')).toHaveValue('We need Node.js');
  });

  it.each([
    ['failed', failedAnalysis('INVALID_OUTPUT'), /couldn't be used/],
    ['timed out', pendingAnalysis(new Date(Date.now() - 6 * 60 * 1000)), /taking too long/],
  ])('offers the form again when the analysis %s', async (_case, analysis, message) => {
    openPage({ analysis });

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(await screen.findByLabelText('Job description')).toHaveValue('We need Node.js');
  });
});
