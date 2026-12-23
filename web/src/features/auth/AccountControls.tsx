import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/apiClient';
import { useAuth } from './useAuth';

// The user's email and a log out button. ProtectedRoute redirects after logout.
export function AccountControls() {
  const { user, logout } = useAuth();
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setPending(true);
    try {
      await logout();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Couldn't log out. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <span className="max-w-60 truncate text-sm text-muted-foreground" title={user?.email}>
        {user?.email}
      </span>
      <Button variant="outline" size="lg" disabled={pending} onClick={handleLogout}>
        {pending ? <Spinner /> : <LogOut aria-hidden="true" />}
        Log out
      </Button>
    </>
  );
}
