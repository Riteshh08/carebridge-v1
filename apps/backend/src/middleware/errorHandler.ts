import { ErrorCode, type ApiErrorResponse } from '@carebridge/shared-types';
import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: ErrorCode.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} not found`,
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    },
  };
  res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId;
  const timestamp = new Date().toISOString();

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, requestId, path: req.originalUrl }, err.message);
    } else {
      logger.warn({ code: err.code, statusCode: err.statusCode, requestId }, err.message);
    }

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
        timestamp,
      },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: err.issues.map((i) => ({
          field: i.path.join('.') || undefined,
          message: i.message,
          code: i.code,
        })),
        requestId,
        timestamp,
      },
    };
    res.status(400).json(payload);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: ErrorCode.CONFLICT,
          message: 'A record with these unique fields already exists',
          requestId,
          timestamp,
        },
      };
      res.status(409).json(payload);
      return;
    }

    if (err.code === 'P2025') {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: ErrorCode.NOT_FOUND,
          message: 'Referenced record not found',
          requestId,
          timestamp,
        },
      };
      res.status(404).json(payload);
      return;
    }
  }

  logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled internal error');

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected internal error occurred',
      requestId,
      timestamp,
    },
  };
  res.status(500).json(payload);
}
