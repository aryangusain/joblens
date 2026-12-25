import { createContext, useContext } from 'react';
import type { User } from '@/lib/apiClient';

interface AuthContextValue {
  /** null when signed out. */
  user: User | null;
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
