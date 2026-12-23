import { createContext, useContext } from 'react';
import type { User } from '@/lib/apiClient';
import type { Credentials } from '@/lib/schemas';

interface AuthContextValue {
  /** null when signed out. */
  user: User | null;
  login: (credentials: Credentials) => Promise<void>;
  signup: (credentials: Credentials) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const auth = useContext(AuthContext);
  if (!auth) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return auth;
}
