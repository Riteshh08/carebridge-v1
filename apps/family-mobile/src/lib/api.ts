import type { ApiResponse, AuthTokensDto } from '@carebridge/shared-types';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_KEY = 'carebridge_family_access_token';
const REFRESH_KEY = 'carebridge_family_refresh_token';

function resolveApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    return process.env.EXPO_PUBLIC_API_BASE_URL;
  }
  if (Platform.OS !== 'web') {
    const hostUri = Constants.expoConfig?.hostUri;
    const host = hostUri?.split(':')[0];
    if (host && !host.endsWith('.exp.direct')) {
      return `http://${host}:4000/api/v1`;
    }
  }
  return 'http://localhost:4000/api/v1';
}

export const API_BASE_URL = resolveApiBaseUrl();

export class FamilyApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'FamilyApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const isWebStorageAvailable = () =>
  Platform.OS === 'web' && typeof globalThis.sessionStorage !== 'undefined';

export const secureTokenStore = {
  getAccessToken: async () =>
    isWebStorageAvailable()
      ? globalThis.sessionStorage.getItem(ACCESS_KEY)
      : SecureStore.getItemAsync(ACCESS_KEY),
  getRefreshToken: async () =>
    isWebStorageAvailable()
      ? globalThis.sessionStorage.getItem(REFRESH_KEY)
      : SecureStore.getItemAsync(REFRESH_KEY),
  setTokens: async (tokens: AuthTokensDto) => {
    if (isWebStorageAvailable()) {
      globalThis.sessionStorage.setItem(ACCESS_KEY, tokens.accessToken);
      globalThis.sessionStorage.setItem(REFRESH_KEY, tokens.refreshToken);
      return;
    }
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken),
      SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken),
    ]);
  },
  clearTokens: async () => {
    if (isWebStorageAvailable()) {
      globalThis.sessionStorage.removeItem(ACCESS_KEY);
      globalThis.sessionStorage.removeItem(REFRESH_KEY);
      return;
    }
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_KEY),
      SecureStore.deleteItemAsync(REFRESH_KEY),
    ]);
  },
};

let refreshPromise: Promise<string | null> | null = null;
let sessionExpiredListener: (() => void) | null = null;

export function setOnSessionExpired(listener: (() => void) | null): void {
  sessionExpiredListener = listener;
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const refreshToken = await secureTokenStore.getRefreshToken();
      if (!refreshToken) return null;

      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-client-type': 'mobile',
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) return null;
      const json = (await res.json()) as ApiResponse<{ tokens: AuthTokensDto }>;
      if (!json.success || !json.data.tokens) return null;

      await secureTokenStore.setTokens(json.data.tokens);
      return json.data.tokens.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function familyFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined | null>;
    skipAuth?: boolean;
  } = {},
  isRetry = false
): Promise<T> {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalized}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-client-type': 'mobile',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth) {
    const token = await secureTokenStore.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && !options.skipAuth && !isRetry) {
    const freshToken = await refreshAccessToken();
    if (freshToken) {
      return familyFetch<T>(path, options, true);
    }
    await secureTokenStore.clearTokens();
    sessionExpiredListener?.();
  }

  const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || (payload && !payload.success)) {
    let msg = payload && !payload.success ? payload.error.message : `HTTP ${res.status}`;
    if (payload && !payload.success && Array.isArray(payload.error.details) && payload.error.details.length > 0) {
      const detailText = payload.error.details
        .map((d: { field?: string; message?: string }) =>
          d.field ? `${d.field}: ${d.message ?? ''}` : (d.message ?? '')
        )
        .filter(Boolean)
        .join('; ');
      if (detailText) msg = `${msg} (${detailText})`;
    }
    const code = payload && !payload.success ? payload.error.code : 'HTTP_ERROR';
    throw new FamilyApiError(msg, res.status, code);
  }

  return (payload as { success: true; data: T }).data;
}
