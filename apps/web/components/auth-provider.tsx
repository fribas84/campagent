'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearToken, getToken, setToken } from '../lib/api';
import { PublicUser } from '../lib/types';

interface AuthState {
  user: PublicUser | null;
  ready: boolean;
  loginDev: (email: string, name: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setReady(true);
      return;
    }
    api<PublicUser>('/auth/me')
      .then(setUser)
      .catch(() => {
        clearToken();
        setUser(null);
      })
      .finally(() => setReady(true));
  }, []);

  const loginDev = useCallback(async (email: string, name: string) => {
    const result = await api<{ token: string; user: PublicUser }>('/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    });
    setToken(result.token);
    setUser(result.user);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    window.location.assign('/');
  }, []);

  const value = useMemo(() => ({ user, ready, loginDev, logout }), [user, ready, loginDev, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fuera del provider');
  return ctx;
}
