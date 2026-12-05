import type { AuthUserDto } from '@carebridge/shared-types';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { adminApi } from './api';

interface AuthContextValue {
  user: AuthUserDto | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    adminApi
      .me()
      .then((me) => {
        if (!active) return;
        if (me.role === 'ADMIN') {
          setUser(me);
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await adminApi.login({ email, password });
    if (session.user.role !== 'ADMIN') {
      await adminApi.logout().catch(() => {});
      throw new Error('Only CareBridge Operations Admins can sign in to this dashboard.');
    }
    setUser(session.user);
  }, []);

  const logout = useCallback(async () => {
    await adminApi.logout().catch(() => {});
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
