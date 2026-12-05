import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { ErrorCode, UserRole } from '@carebridge/shared-types';
import { CareBridgeApiError, CareBridgeClient, InMemoryTokenStorage } from '../index.js';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('CareBridgeClient automatic token refresh', () => {
  it('refreshes token once on 401 and retries parallel requests', async () => {
    const storage = new InMemoryTokenStorage();
    storage.setTokens({
      accessToken: 'expired-access',
      refreshToken: 'valid-refresh-token-123456',
      expiresInSeconds: 900,
    });

    let refreshCount = 0;

    const fetchMock = mock.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;

      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return jsonResponse(200, {
          success: true,
          data: {
            tokens: {
              accessToken: 'fresh-access-token',
              refreshToken: 'fresh-refresh-token-123456',
              expiresInSeconds: 900,
            },
          },
        });
      }

      if (url.endsWith('/auth/me')) {
        if (authHeader === 'Bearer expired-access') {
          return jsonResponse(401, {
            success: false,
            error: {
              code: ErrorCode.TOKEN_EXPIRED,
              message: 'Access token expired',
              timestamp: new Date().toISOString(),
            },
          });
        }

        if (authHeader === 'Bearer fresh-access-token') {
          return jsonResponse(200, {
            success: true,
            data: {
              id: 'usr_12345678',
              email: 'meera@example.com',
              phone: '+919876543210',
              fullName: 'Meera Kulkarni',
              role: UserRole.CUSTOMER,
              status: 'ACTIVE',
              city: 'Pune',
              createdAt: new Date().toISOString(),
            },
          });
        }
      }

      return jsonResponse(404, { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
    });

    const client = new CareBridgeClient({
      baseUrl: 'http://localhost:4000/api/v1',
      tokenStorage: storage,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const [me1, me2] = await Promise.all([client.auth.me(), client.auth.me()]);

    assert.equal(me1.email, 'meera@example.com');
    assert.equal(me2.email, 'meera@example.com');
    assert.equal(refreshCount, 1);
    assert.equal(storage.getAccessToken(), 'fresh-access-token');
  });

  it('clears tokens and calls onSessionExpired when refresh fails', async () => {
    const storage = new InMemoryTokenStorage();
    storage.setTokens({
      accessToken: 'expired-access',
      refreshToken: 'revoked-refresh-token-1234',
      expiresInSeconds: 900,
    });
    const onSessionExpired = mock.fn();

    const fetchMock = mock.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse(401, {
          success: false,
          error: {
            code: ErrorCode.UNAUTHORIZED,
            message: 'Refresh token revoked',
            timestamp: new Date().toISOString(),
          },
        });
      }
      return jsonResponse(401, {
        success: false,
        error: {
          code: ErrorCode.TOKEN_EXPIRED,
          message: 'Expired',
          timestamp: new Date().toISOString(),
        },
      });
    });

    const client = new CareBridgeClient({
      baseUrl: 'http://localhost:4000/api/v1',
      tokenStorage: storage,
      fetchImpl: fetchMock as unknown as typeof fetch,
      onSessionExpired,
    });

    await assert.rejects(() => client.auth.me(), CareBridgeApiError);
    assert.equal(onSessionExpired.mock.callCount(), 1);
    assert.equal(storage.getAccessToken(), null);
    assert.equal(storage.getRefreshToken(), null);
  });
});
