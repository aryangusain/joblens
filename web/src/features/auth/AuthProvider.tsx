import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  ApiError,
  apiRequest,
  refreshSession,
  setSessionListener,
  withRefreshLock,
  type Session,
  type User,
} from '@/lib/apiClient';
import { setAccessToken } from '@/lib/authToken';
import type { Credentials } from '@/lib/schemas';
import { AuthContext } from './useAuth';

type AuthState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: User };

// Holds who is signed in. Pages only render once that is known, so they never
// have to handle an "unknown yet" state.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const queryClient = useQueryClient();
  // A ref because it is only compared, never shown.
  const lastUserId = useRef<string | null>(null);

  const startSession = useCallback(
    ({ user }: Session) => {
      // Another tab can sign in as someone else, and tabs share the cookie. Drop
      // the previous user's data and reload whatever is on screen.
      if (lastUserId.current !== null && lastUserId.current !== user.id) {
        void queryClient.resetQueries();
      }
      lastUserId.current = user.id;
      setState({ status: 'authenticated', user });
    },
    [queryClient],
  );

  const endSession = useCallback(() => {
    lastUserId.current = null;
    queryClient.clear();
    setState({ status: 'anonymous' });
  }, [queryClient]);

  const showRestoreError = useCallback(() => setState({ status: 'error' }), []);

  useEffect(() => {
    setSessionListener({ onRefreshed: startSession, onExpired: endSession });
    // StrictMode runs this twice in development; both calls share one request.
    void restoreSession(showRestoreError);
    return () => setSessionListener(null);
  }, [startSession, endSession, showRestoreError]);

  const auth = useMemo(() => {
    async function authenticate(path: string, credentials: Credentials) {
      const { data } = await apiRequest<Session>(path, { method: 'POST', body: credentials });
      setAccessToken(data.accessToken);
      startSession(data);
    }

    return {
      login: (credentials: Credentials) => authenticate('/auth/login', credentials),
      signup: (credentials: Credentials) => authenticate('/auth/signup', credentials),
      // If the request fails the cookie still works, so the user stays signed in
      // and the caller shows the error.
      logout: async () => {
        await withRefreshLock(() => apiRequest<void>('/auth/logout', { method: 'POST' }));
        setAccessToken(null);
        endSession();
      },
    };
  }, [startSession, endSession]);

  const user = state.status === 'authenticated' ? state.user : null;
  const value = useMemo(() => ({ ...auth, user }), [auth, user]);

  if (state.status === 'loading') {
    return (
      <FullPage>
        <Spinner className="size-8 text-primary" />
      </FullPage>
    );
  }

  if (state.status === 'error') {
    const retry = () => {
      setState({ status: 'loading' });
      void restoreSession(showRestoreError);
    };
    return (
      <FullPage>
        <h1 className="text-2xl font-bold">Couldn&apos;t restore your session</h1>
        <p className="text-muted-foreground">
          The server didn&apos;t respond as expected. Please try again in a moment.
        </p>
        <Button size="lg" onClick={retry}>
          Try again
        </Button>
      </FullPage>
    );
  }

  return <AuthContext value={value}>{children}</AuthContext>;
}

// The access token doesn't survive a reload, but the refresh cookie does. The
// session listener handles success, and a 401, which just means signed out.
async function restoreSession(onError: () => void): Promise<void> {
  try {
    await refreshSession();
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) {
      onError();
    }
  }
}

function FullPage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
      {children}
    </main>
  );
}
