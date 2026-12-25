import type { UseFormGetValues } from 'react-hook-form';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './apiClient';
import { applyApiError } from './formErrors';

// Any form shape will do.
interface Credentials {
  email: string;
  password: string;
}

function fakeForm() {
  // Cast because getValues has overloads that a simple fake doesn't match.
  const getValues = (() => ({ email: '', password: '' })) as UseFormGetValues<Credentials>;
  return { getValues, setError: vi.fn() };
}

const toastError = vi.spyOn(toast, 'error');
afterEach(() => vi.clearAllMocks());

describe('applyApiError', () => {
  it('puts validation errors on their fields', () => {
    const form = fakeForm();

    applyApiError(
      new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { field: 'email', message: 'Bad email' },
        { field: 'password', message: 'Too short' },
      ]),
      form,
    );

    expect(form.setError).toHaveBeenCalledWith('email', { message: 'Bad email' });
    expect(form.setError).toHaveBeenCalledWith('password', { message: 'Too short' });
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows a toast for a validation error on a field the form does not have', () => {
    const form = fakeForm();

    applyApiError(
      new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { field: 'params.id', message: 'Invalid' },
      ]),
      form,
    );

    expect(form.setError).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Request validation failed');
  });

  it('shows the API message in a toast for other errors', () => {
    const form = fakeForm();

    applyApiError(new ApiError(429, 'RATE_LIMITED', 'Too many requests'), form);

    expect(form.setError).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Too many requests');
  });
});
