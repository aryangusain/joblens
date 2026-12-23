import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { SubmitButton } from '@/components/SubmitButton';
import { TextField } from '@/components/TextField';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/apiClient';
import { applyApiError } from '@/lib/formErrors';
import { loginSchema, type Credentials } from '@/lib/schemas';
import { usePageTitle } from '@/lib/usePageTitle';
import { AuthLayout } from './AuthLayout';
import { useAuth } from './useAuth';

export function LoginPage() {
  usePageTitle('Log in');
  const { login } = useAuth();
  const form = useForm<Credentials>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  // GuestRoute redirects once this succeeds.
  const submit = form.handleSubmit(async (credentials) => {
    try {
      await login(credentials);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        // On the form, not a field: the API doesn't say which one was wrong.
        form.setError('root', { message: error.message });
      } else {
        applyApiError(error, form);
      }
    }
  });

  return (
    <AuthLayout
      title="Log in"
      alternative={{ text: 'No account yet?', label: 'Sign up', to: '/signup' }}
    >
      {/* noValidate: our own messages instead of the browser's. */}
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          <FieldError>{errors.root?.message}</FieldError>
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...form.register('email')}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...form.register('password')}
          />
          <SubmitButton pending={isSubmitting}>Log in</SubmitButton>
        </FieldGroup>
      </form>
    </AuthLayout>
  );
}
