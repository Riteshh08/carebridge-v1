import type { AuthSessionDto, AuthUserDto } from '@carebridge/shared-types';
import type { LoginInput, RegisterInput } from '@carebridge/shared-validation';
import * as Notifications from 'expo-notifications';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { associateFetch, secureTokenStore, setOnSessionExpired } from './api';
import { offlineQueue } from './offlineQueue';

interface AssociateAuthContextValue {
  user: AuthUserDto | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: Omit<RegisterInput, 'role'>) => Promise<void>;
  logout: () => Promise<void>;
}

const AssociateAuthContext = createContext<AssociateAuthContextValue | null>(null);

async function registerPushTokenBestEffort(): Promise<void> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return;
    const tokenRes = await Notifications.getExpoPushTokenAsync().catch(() => null);
    if (tokenRes?.data) {
      await associateFetch('/notifications/device-tokens', {
        method: 'POST',
        body: {
          platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
          token: tokenRes.data,
          deviceName: `CareBridge Associate (${Platform.OS})`,
        },
      });
    }
  } catch {
    // Non-fatal in simulators
  }
}

export function AssociateAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setOnSessionExpired(() => setUser(null));
    void offlineQueue.load();
    let active = true;

    (async () => {
      try {
        const token = await secureTokenStore.getAccessToken();
        if (!token) {
          if (active) setUser(null);
          return;
        }
        const me = await associateFetch<AuthUserDto>('/auth/me');
        if (active && me.role === 'ASSOCIATE') {
          setUser(me);
        } else {
          await secureTokenStore.clearTokens();
          if (active) setUser(null);
        }
      } catch {
        await secureTokenStore.clearTokens();
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
      setOnSessionExpired(null);
    };
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const session = await associateFetch<AuthSessionDto>('/auth/login', {
      method: 'POST',
      body: input,
      skipAuth: true,
    });
    if (session.user.role !== 'ASSOCIATE') {
      throw new Error('Please sign in with a Care Associate account.');
    }
    await secureTokenStore.setTokens(session.tokens);
    setUser(session.user);
    void registerPushTokenBestEffort();
  }, []);

  const register = useCallback(async (input: Omit<RegisterInput, 'role'>) => {
    const session = await associateFetch<AuthSessionDto>('/auth/register', {
      method: 'POST',
      body: { ...input, role: 'ASSOCIATE', city: 'Pune' },
      skipAuth: true,
    });
    await secureTokenStore.setTokens(session.tokens);
    setUser(session.user);
    void registerPushTokenBestEffort();
  }, []);

  const logout = useCallback(async () => {
    await associateFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    await secureTokenStore.clearTokens();
    setUser(null);
  }, []);

  return (
    <AssociateAuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AssociateAuthContext.Provider>
  );
}

export function useAssociateAuth(): AssociateAuthContextValue {
  const ctx = useContext(AssociateAuthContext);
  if (!ctx) throw new Error('useAssociateAuth must be used inside AssociateAuthProvider');
  return ctx;
}
