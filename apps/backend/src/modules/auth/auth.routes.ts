import { Router, type Request, type RequestHandler, type Response } from 'express';
import { env } from '../../config/env.js';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { generateCsrfToken } from '../../utils/crypto.js';
import { UnauthorizedError } from '../../utils/errors.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';
import type { AuthService, SessionClientMeta } from './auth.service.js';
import {
  cookieRefreshSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  sessionIdParamSchema,
} from './auth.validation.js';

interface AuthRouterDeps {
  authService: AuthService;
  authenticate: RequestHandler;
  limiters: {
    loginLimiter: RequestHandler;
    registerLimiter: RequestHandler;
    forgotPasswordLimiter: RequestHandler;
  };
}

function getClientMeta(req: Request): SessionClientMeta {
  return {
    deviceInfo: req.header('x-device-info') ?? undefined,
    ipAddress: req.ip,
    userAgent: req.header('user-agent') ?? undefined,
    requestId: req.requestId,
  };
}

function wantsCookieTransport(req: Request): boolean {
  return req.header('x-client-type') === 'admin-web';
}

function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    maxAge: env.JWT_ACCESS_EXPIRES_SECONDS * 1000,
    path: '/',
  });
  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000,
    path: '/',
  });
  res.cookie(CSRF_TOKEN_COOKIE, generateCsrfToken(), {
    httpOnly: false, // Readable by Admin Web JS to echo in x-csrf-token header
    secure: isProd,
    sameSite: 'strict',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000,
    path: '/',
  });
}

function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_TOKEN_COOKIE, { path: '/' });
  res.clearCookie(REFRESH_TOKEN_COOKIE, { path: '/' });
  res.clearCookie(CSRF_TOKEN_COOKIE, { path: '/' });
}

export function createAuthRouter({ authService, authenticate, limiters }: AuthRouterDeps): Router {
  const router = Router();

  router.post(
    '/register',
    limiters.registerLimiter,
    validateRequest({ body: registerSchema }),
    asyncHandler(async (req, res) => {
      const session = await authService.register(req.body, getClientMeta(req));
      if (wantsCookieTransport(req)) {
        setAuthCookies(res, session.tokens.accessToken, session.tokens.refreshToken);
      }
      sendSuccess(res, session, 201);
    })
  );

  router.post(
    '/login',
    limiters.loginLimiter,
    validateRequest({ body: loginSchema }),
    asyncHandler(async (req, res) => {
      const session = await authService.login(req.body, getClientMeta(req));
      if (wantsCookieTransport(req)) {
        setAuthCookies(res, session.tokens.accessToken, session.tokens.refreshToken);
      }
      sendSuccess(res, session);
    })
  );

  router.post(
    '/refresh',
    validateRequest({ body: cookieRefreshSchema }),
    asyncHandler(async (req, res) => {
      const rawToken =
        (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) ||
        (typeof req.cookies?.[REFRESH_TOKEN_COOKIE] === 'string' &&
          req.cookies[REFRESH_TOKEN_COOKIE]);

      if (!rawToken) {
        throw new UnauthorizedError('Refresh token is required');
      }

      const rotated = await authService.refreshSession(rawToken, getClientMeta(req));
      if (wantsCookieTransport(req) || req.cookies?.[REFRESH_TOKEN_COOKIE]) {
        setAuthCookies(res, rotated.tokens.accessToken, rotated.tokens.refreshToken);
      }
      sendSuccess(res, rotated);
    })
  );

  router.post(
    '/forgot-password',
    limiters.forgotPasswordLimiter,
    validateRequest({ body: forgotPasswordSchema }),
    asyncHandler(async (req, res) => {
      const result = await authService.forgotPassword(req.body.email, getClientMeta(req));
      sendSuccess(res, result);
    })
  );

  router.post(
    '/logout',
    authenticate,
    asyncHandler(async (req, res) => {
      await authService.logout(req.auth!, getClientMeta(req));
      clearAuthCookies(res);
      sendSuccess(res, { loggedOut: true });
    })
  );

  router.get(
    '/me',
    authenticate,
    asyncHandler(async (req, res) => {
      const user = await authService.getMe(req.auth!.userId);
      sendSuccess(res, user);
    })
  );

  router.get(
    '/sessions',
    authenticate,
    asyncHandler(async (req, res) => {
      const sessions = await authService.listUserSessions(req.auth!.userId);
      sendSuccess(res, { sessions, currentSessionId: req.auth!.sessionId });
    })
  );

  router.delete(
    '/sessions/:sessionId',
    authenticate,
    validateRequest({ params: sessionIdParamSchema }),
    asyncHandler(async (req, res) => {
      const sessionId = String(req.params.sessionId);
      await authService.revokeSession(req.auth!, sessionId, getClientMeta(req));
      if (sessionId === req.auth!.sessionId) {
        clearAuthCookies(res);
      }
      sendSuccess(res, { revokedSessionId: sessionId });
    })
  );

  return router;
}
