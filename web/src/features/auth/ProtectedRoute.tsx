import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './useAuth';

// Wraps pages that need a signed-in user. This is only for the user's benefit:
// the API checks the token on every request.
export function ProtectedRoute() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    // GuestRoute reads "from" to come back here after login.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
