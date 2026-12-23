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

async function submitLogin() {
  fireEvent.change(await screen.findByLabelText('Email'), {
    target: { value: 'user@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('signed out', () => {
  it('shows the landing page at / with links to sign up and log in', async () => {
    mockApi(signedOut);
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/job application/i);
    expect(screen.getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/signup');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  });

  it('asks for login on a protected page, then returns to it', async () => {
    mockApi({
      ...signedIn,
      ...signedOut,
      '/auth/login': () => jsonResponse(200, { data: session }),
    });
    renderApp('/settings');

    await submitLogin();

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  it('shows wrong credentials in the form', async () => {
    mockApi({
      ...signedOut,
      '/auth/login': () => errorResponse(401, 'UNAUTHORIZED', 'Invalid credentials'),
    });
    renderApp('/login');

    await submitLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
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
