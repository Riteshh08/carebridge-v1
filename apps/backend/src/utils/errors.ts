import { ErrorCode, type ApiErrorDetail } from '@carebridge/shared-types';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode | string;
  public readonly details?: ApiErrorDetail[];

  constructor(params: {
    message: string;
    statusCode: number;
    code: ErrorCode | string;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = this.constructor.name;
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: ApiErrorDetail[]) {
    super({ message, statusCode: 400, code: ErrorCode.VALIDATION_ERROR, details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code: ErrorCode = ErrorCode.UNAUTHORIZED) {
    super({ message, statusCode: 401, code });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to access this resource') {
    super({ message, statusCode: 403, code: ErrorCode.FORBIDDEN });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource not found') {
    super({ message, statusCode: 404, code: ErrorCode.NOT_FOUND });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super({ message, statusCode: 409, code: ErrorCode.CONFLICT });
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'File exceeds maximum allowed size of 10MB') {
    super({ message, statusCode: 413, code: ErrorCode.VALIDATION_ERROR });
  }
}

export class RateLimitedError extends AppError {
  constructor(message = 'Too many requests, please try again later') {
    super({ message, statusCode: 429, code: ErrorCode.RATE_LIMITED });
  }
}

export class GeofenceOutOfRangeError extends AppError {
  constructor(distanceMeters: number, maxRadiusMeters: number) {
    super({
      message: `Location is ${Math.round(distanceMeters)}m from parent residence (allowed radius: ${maxRadiusMeters}m)`,
      statusCode: 422,
      code: ErrorCode.GEOFENCE_OUT_OF_RANGE,
    });
  }
}
