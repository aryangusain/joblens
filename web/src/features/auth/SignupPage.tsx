import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { SubmitButton } from '@/components/SubmitButton';
import { TextField } from '@/components/TextField';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/apiClient';
import { applyApiError } from '@/lib/formErrors';
import { MIN_PASSWORD_CHARACTERS, signupSchema, type Credentials } from '@/lib/schemas';
import { usePageTitle } from '@/lib/usePageTitle';
import { AuthLayout } from './AuthLayout';
import { useAuth } from './useAuth';

export function SignupPage() {
  usePageTitle('Sign up');
  const { signup } = useAuth();
  const form = useForm<Credentials>({
    resolver: zodResolver(signupSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  // Signing up also logs in, and GuestRoute then redirects.
  const submit = form.handleSubmit(async (credentials) => {
    try {
      await signup(credentials);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        form.setError('email', { message: error.message });
      } else {
        applyApiError(error, form);
      }
    }
  });

  return (
    <AuthLayout
      title="Create your account"
      alternative={{ text: 'Already have an account?', label: 'Log in', to: '/login' }}
    >
      {/* noValidate: our own messages instead of the browser's. */}
      <form onSubmit={submit} noValidate>
        <FieldGroup>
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
            autoComplete="new-password"
            hint={`At least ${MIN_PASSWORD_CHARACTERS} characters`}
            error={errors.password?.message}
            {...form.register('password')}
          />
          <SubmitButton pending={isSubmitting}>Sign up</SubmitButton>
        </FieldGroup>
      </form>
    </AuthLayout>
  );
}
