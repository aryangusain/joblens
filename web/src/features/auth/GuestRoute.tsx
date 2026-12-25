import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { useAuth } from './useAuth';

// Wraps pages for signed-out users. Someone who is signed in already, perhaps
// through another tab, goes on to the page they wanted.
export function GuestRoute() {
  const { user } = useAuth();
  const state = useLocation().state as { from?: Location } | null;

  if (user) {
    return <Navigate to={state?.from ?? '/applications'} replace />;
  }
  return <Outlet />;
}
