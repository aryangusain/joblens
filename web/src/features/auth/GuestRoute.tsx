import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { useAuth } from './useAuth';

// Wraps pages for signed-out users. It also does the redirect after login: once
// the user is set, this renders again and sends them on.
export function GuestRoute() {
  const { user } = useAuth();
  const state = useLocation().state as { from?: Location } | null;

  if (user) {
    return <Navigate to={state?.from ?? '/applications'} replace />;
  }
  return <Outlet />;
}
