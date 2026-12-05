import { ErrorCode, type ApiErrorResponse } from '@carebridge/shared-types';
import type { Request, Response } from 'express';
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';

export interface RateLimitOverrides {
  authLoginMax?: number;
  authRegisterMax?: number;
  forgotPasswordMax?: number;
  sosMax?: number;
  apiMax?: number;
}

function buildLimiter(windowMs: number, max: number, message: string): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req: Request, res: Response) => {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: ErrorCode.RATE_LIMITED,
          message,
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };
      res.status(429).json(payload);
    },
  });
}

export function createRateLimiters(overrides: RateLimitOverrides = {}) {
  return {
    loginLimiter: buildLimiter(
      15 * 60 * 1000,
      overrides.authLoginMax ?? 10,
      'Too many login attempts. Please wait 15 minutes before retrying.'
    ),
    registerLimiter: buildLimiter(
      60 * 60 * 1000,
      overrides.authRegisterMax ?? 8,
      'Too many registration attempts from this IP. Please try again later.'
    ),
    forgotPasswordLimiter: buildLimiter(
      15 * 60 * 1000,
      overrides.forgotPasswordMax ?? 5,
      'Too many password reset requests. Please try again later.'
    ),
    sosLimiter: buildLimiter(
      5 * 60 * 1000,
      overrides.sosMax ?? 15,
      'SOS rate threshold reached. Contact CareBridge Ops directly by phone.'
    ),
    apiLimiter: buildLimiter(
      60 * 1000,
      overrides.apiMax ?? 180,
      'Rate limit exceeded. Slow down requests.'
    ),
  };
}
