import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError } from './apiClient';

interface FieldError {
  field: string;
  message: string;
}

// Shows a failed submit to the user: validation errors go beside their fields,
// and anything that doesn't belong to a field goes in a toast.
export function applyApiError<T extends FieldValues>(
  error: unknown,
  form: Pick<UseFormReturn<T>, 'getValues' | 'setError'>,
): void {
  if (!(error instanceof ApiError)) {
    toast.error('Something went wrong. Please try again.');
    return;
  }

  const fieldErrors = error.code === 'VALIDATION_ERROR' ? error.details.filter(isFieldError) : [];
  const knownFields = Object.keys(form.getValues());
  const matching = fieldErrors.filter(({ field }) => knownFields.includes(field));

  for (const { field, message } of matching) {
    form.setError(field as Path<T>, { message });
  }
  if (matching.length === 0 || matching.length < fieldErrors.length) {
    toast.error(error.message);
  }
}

function isFieldError(detail: unknown): detail is FieldError {
  return (
    typeof detail === 'object' &&
    detail !== null &&
    'field' in detail &&
    typeof detail.field === 'string' &&
    'message' in detail &&
    typeof detail.message === 'string'
  );
}
