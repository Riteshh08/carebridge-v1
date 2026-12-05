import type { ApiResponse, AuthTokensDto } from '@carebridge/shared-types';
import { CareBridgeApiError } from './errors.js';
import type { TokenStorage } from './token-storage.js';

export interface HttpClientConfig {
  baseUrl: string;
  tokenStorage: TokenStorage;
  fetchImpl?: typeof fetch;
  onSessionExpired?: () => void;
  defaultHeaders?: Record<string, string>;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  signal?: AbortSignal;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly tokenStorage: TokenStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly onSessionExpired?: () => void;
  private readonly defaultHeaders: Record<string, string>;
  private refreshInFlight: Promise<AuthTokensDto | null> | null = null;

  constructor(config: HttpClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.tokenStorage = config.tokenStorage;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.onSessionExpired = config.onSessionExpired;
    this.defaultHeaders = config.defaultHeaders ?? {};
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return this.executeRequest<T>(path, options, false);
  }

  private async executeRequest<T>(
    path: string,
    options: RequestOptions,
    isRetryAfterRefresh: boolean
  ): Promise<T> {
    const url = this.buildUrl(path, options.query);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...this.defaultHeaders,
      ...options.headers,
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (!options.skipAuth) {
      const accessToken = await this.tokenStorage.getAccessToken();
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
    }

    const response = await this.fetchImpl(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    if (response.status === 401 && !options.skipAuth && !isRetryAfterRefresh) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        return this.executeRequest<T>(path, options, true);
      }
      await this.tokenStorage.clearTokens();
      this.onSessionExpired?.();
    }

    const text = await response.text();
    let parsed: ApiResponse<T> | null = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as ApiResponse<T>;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok || (parsed && parsed.success === false)) {
      throw CareBridgeApiError.fromResponse(
        response.status,
        parsed && parsed.success === false ? parsed : null
      );
    }

    if (parsed && parsed.success === true) {
      return parsed.data;
    }

    return undefined as T;
  }

  /** Deduplicates concurrent refresh attempts when multiple API calls receive 401 simultaneously. */
  private async refreshAccessToken(): Promise<AuthTokensDto | null> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = (async () => {
      try {
        const refreshToken = await this.tokenStorage.getRefreshToken();
        if (!refreshToken) {
          return null;
        }

        const response = await this.fetchImpl(this.buildUrl('/auth/refresh'), {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...this.defaultHeaders,
          },
          body: JSON.stringify({ refreshToken }),
        });

        if (!response.ok) {
          return null;
        }

        const payload = (await response.json()) as ApiResponse<{ tokens: AuthTokensDto }>;
        if (!payload.success || !payload.data?.tokens) {
          return null;
        }

        await this.tokenStorage.setTokens(payload.data.tokens);
        return payload.data.tokens;
      } catch {
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private buildUrl(
    path: string,
    query?: Record<string, string | number | boolean | undefined | null>
  ): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }
}
