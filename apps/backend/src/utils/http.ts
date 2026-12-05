import type { ApiSuccessResponse } from '@carebridge/shared-types';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export function sendSuccess<T>(res: Response, data: T, statusCode = 200): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: {
      requestId: res.locals.requestId as string | undefined,
      timestamp: new Date().toISOString(),
    },
  };
  return res.status(statusCode).json(payload);
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
