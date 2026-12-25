import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorResponse, jsonResponse, mockApi, renderApp, session } from './testUtils';

const signedIn = {
  '/auth/refresh': () => jsonResponse(200, { data: session }),
  '/applications': () =>
    jsonResponse(200, { data: { applications: [] }, meta: { nextCursor: null } }),
  '/resume': () => errorResponse(404, 'NOT_FOUND'),
};
const signedOut = { '/auth/refresh': () => errorResponse(401, 'UNAUTHORIZED') };

afterEach(() => vi.unstubAllGlobals());

async function findGoogleLink() {
  return screen.findByRole('link', { name: 'Continue with Google' });
}

describe('signed out', () => {
  it('shows the landing page at / with links to log in', async () => {
    mockApi(signedOut);
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/job application/i);
    expect(screen.getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  });

  it('asks for login on a protected page, and has Google return to it', async () => {
    mockApi(signedOut);
    renderApp('/applications?status=OA');

    expect(await findGoogleLink()).toHaveAttribute(
      'href',
      '/api/v1/auth/google?returnTo=%2Fapplications%3Fstatus%3DOA',
    );
  });

  it('returns to the applications list when login was opened directly', async () => {
    mockApi(signedOut);
    renderApp('/login');

    expect(await findGoogleLink()).toHaveAttribute(
      'href',
      '/api/v1/auth/google?returnTo=%2Fapplications',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['cancelled', 'Google sign-in was cancelled.'],
    ['failed', "Couldn't sign you in with Google. Please try again."],
  ])('explains a login that was %s', async (error, message) => {
    mockApi(signedOut);
    renderApp(`/login?error=${error}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});

describe('signed in', () => {
  it('goes from / to the applications page', async () => {
    mockApi(signedIn);
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    expect(screen.getByText('user@example.com')).toBeInTheDocument();
  });

  it('returns to the login page after logging out', async () => {
    mockApi({ ...signedIn, '/auth/logout': () => new Response(null, { status: 204 }) });
    renderApp('/applications');

    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('stays signed in and shows a message if logging out fails', async () => {
    mockApi({ ...signedIn, '/auth/logout': () => errorResponse(500, 'INTERNAL_ERROR', 'Oh no') });
    renderApp('/applications');

    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Oh no')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Applications' })).toBeInTheDocument();
  });

  it('changes page from the navbar, and says so with the link, title and focus', async () => {
    mockApi(signedIn);
    renderApp('/applications');

    fireEvent.click(await screen.findByRole('link', { name: 'Settings' }));

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Applications' })).not.toHaveAttribute('aria-current');
    expect(document.title).toBe('Settings · JobLens');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('closes the mobile menu after following a link', async () => {
    mockApi(signedIn);
    renderApp('/applications');

    fireEvent.click(await screen.findByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
    // Not on "Log out", where a second Enter would sign the user out.
    expect(screen.getByRole('dialog', { name: 'Menu' })).toHaveFocus();
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });
});

describe('any visitor', () => {
  it('shows the 404 page for an unknown URL', async () => {
    mockApi(signedOut);
    renderApp('/nope');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('can retry when the session check fails', async () => {
    const responses = [errorResponse(500, 'INTERNAL_ERROR'), jsonResponse(200, { data: session })];
    mockApi({ ...signedIn, '/auth/refresh': () => responses.shift()! });
    renderApp('/applications');

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Applications' })).toBeInTheDocument();
  });
});
