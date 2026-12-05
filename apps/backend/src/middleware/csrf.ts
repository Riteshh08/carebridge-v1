import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError } from '../utils/errors.js';

export const ACCESS_TOKEN_COOKIE = 'cb_access_token';
export const REFRESH_TOKEN_COOKIE = 'cb_refresh_token';
export const CSRF_TOKEN_COOKIE = 'cb_csrf_token';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Enforces double-submit CSRF protection when authentication is carried via cookies
 * (e.g. Admin Web browser sessions). Bearer-authenticated mobile requests bypass CSRF.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const hasAuthHeader = Boolean(req.header('authorization')?.startsWith('Bearer '));
  const hasCookieSession = Boolean(
    req.cookies?.[ACCESS_TOKEN_COOKIE] || req.cookies?.[REFRESH_TOKEN_COOKIE]
  );

  // Mobile / API Bearer clients do not rely on ambient cookies
  if (hasAuthHeader && !hasCookieSession) {
    next();
    return;
  }

  // Only enforce CSRF if a cookie-based session is active or explicitly using cookie auth
  if (!hasCookieSession) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_TOKEN_COOKIE];
  const headerToken = req.header(CSRF_HEADER_NAME);

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length < 16 ||
    cookieToken.length !== headerToken.length
  ) {
    next(new ForbiddenError('Missing or invalid CSRF token'));
    return;
  }

  const matches = crypto.timingSafeEqual(
    Buffer.from(cookieToken, 'utf8'),
    Buffer.from(headerToken, 'utf8')
  );

  if (!matches) {
    next(new ForbiddenError('CSRF token mismatch'));
    return;
  }

  next();
}
