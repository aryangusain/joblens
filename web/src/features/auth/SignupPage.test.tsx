import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorResponse, mockApi, renderApp } from '@/testUtils';

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    '/auth/refresh': () => errorResponse(401, 'UNAUTHORIZED'),
    '/auth/signup': () => errorResponse(409, 'CONFLICT', 'Email is already registered'),
  });
});
afterEach(() => vi.unstubAllGlobals());

async function submit(email: string, password: string) {
  renderApp('/signup');
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
}

describe('SignupPage', () => {
  it('shows an error on each invalid field and sends nothing', async () => {
    await submit('not-an-email', 'short');

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(api.callsTo('/auth/signup')).toHaveLength(0);
  });

  it('counts the password limit in bytes, like the API', async () => {
    // 20 characters but 80 bytes.
    await submit('user@example.com', '😀'.repeat(20));

    expect(await screen.findByText('Password is too long')).toBeInTheDocument();
    expect(api.callsTo('/auth/signup')).toHaveLength(0);
  });

  it('shows a taken email on the email field', async () => {
    await submit('user@example.com', 'long-enough');

    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInvalid();
  });
});
