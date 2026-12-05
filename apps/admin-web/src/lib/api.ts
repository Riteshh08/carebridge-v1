import type { ApiResponse, AuthUserDto } from '@carebridge/shared-types';

const API_BASE_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ??
  '/api/v1';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class AdminApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'AdminApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function readCookieValue(cookieHeader: string, name: string): string | null {
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return null;
}

export function formatInr(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptCookieRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const csrf = typeof document !== 'undefined' ? readCookieValue(document.cookie, 'cb_csrf_token') : null;
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-client-type': 'admin-web',
          ...(csrf ? { 'x-csrf-token': csrf } : {}),
        },
        body: JSON.stringify({}),
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function adminFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined | null>;
    skipAuthRefresh?: boolean;
  } = {},
  isRetry = false
): Promise<T> {
  const method = options.method ?? 'GET';
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalized}`, window.location.origin);

  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-client-type': 'admin-web',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (MUTATING_METHODS.has(method) && typeof document !== 'undefined') {
    const csrfToken = readCookieValue(document.cookie, 'cb_csrf_token');
    if (csrfToken) {
      headers['x-csrf-token'] = csrfToken;
    }
  }

  const res = await fetch(url.toString(), {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && !options.skipAuthRefresh && !isRetry) {
    const refreshed = await attemptCookieRefresh();
    if (refreshed) {
      return adminFetch<T>(path, options, true);
    }
  }

  const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || (payload && payload.success === false)) {
    const message =
      payload && !payload.success ? payload.error.message : `Request failed (${res.status})`;
    const code = payload && !payload.success ? payload.error.code : 'HTTP_ERROR';
    throw new AdminApiError(message, res.status, code);
  }

  return (payload as { success: true; data: T }).data;
}

export const adminApi = {
  login: (body: { email: string; password: string }) =>
    adminFetch<{ user: AuthUserDto }>('/auth/login', {
      method: 'POST',
      body,
      skipAuthRefresh: true,
    }),
  logout: () => adminFetch<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => adminFetch<AuthUserDto>('/auth/me'),
};
