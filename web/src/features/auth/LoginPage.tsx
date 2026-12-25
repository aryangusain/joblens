import { useLocation, useSearchParams, type Location } from 'react-router';
import googleLogo from '@/assets/google.svg';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { usePageTitle } from '@/lib/usePageTitle';
import { AuthLayout } from './AuthLayout';

// The API sends the user back here with ?error= when a login doesn't finish.
const errorMessages: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled.',
  failed: "Couldn't sign you in with Google. Please try again.",
};

export function LoginPage() {
  usePageTitle('Log in');
  const [searchParams] = useSearchParams();
  const state = useLocation().state as { from?: Location } | null;
  const error = errorMessages[searchParams.get('error') ?? ''];

  return (
    <AuthLayout title="Log in">
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground">
          New here? Your account is created the first time you continue with Google.
        </p>
        <FieldError>{error}</FieldError>
        <Button asChild variant="outline" size="lg">
          {/* A plain link, not a router one: it leaves the app for the API,
              which redirects to Google. */}
          <a href={googleLoginUrl(state?.from)}>
            <img src={googleLogo} alt="" className="size-4" />
            Continue with Google
          </a>
        </Button>
      </div>
    </AuthLayout>
  );
}

// Router state is lost on the way to Google, so the page that ProtectedRoute
// sent the user from travels in the URL instead.
function googleLoginUrl(from?: Location): string {
  const returnTo = from ? `${from.pathname}${from.search}` : '/applications';
  return `/api/v1/auth/google?${new URLSearchParams({ returnTo })}`;
}
