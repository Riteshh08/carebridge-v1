import { ErrorCode, type ApiErrorDetail, type ApiErrorResponse } from '@carebridge/shared-types';

export class CareBridgeApiError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode | string;
  public readonly details?: ApiErrorDetail[];
  public readonly requestId?: string;

  constructor(params: {
    message: string;
    statusCode: number;
    code: ErrorCode | string;
    details?: ApiErrorDetail[];
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'CareBridgeApiError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details;
    this.requestId = params.requestId;
  }

  static fromResponse(statusCode: number, payload: Partial<ApiErrorResponse> | null): CareBridgeApiError {
    if (payload?.error) {
      return new CareBridgeApiError({
        message: payload.error.message || `HTTP ${statusCode}`,
        statusCode,
        code: payload.error.code || ErrorCode.INTERNAL_ERROR,
        details: payload.error.details,
        requestId: payload.error.requestId,
      });
    }

    return new CareBridgeApiError({
      message: `Request failed with status ${statusCode}`,
      statusCode,
      code: statusCode === 401 ? ErrorCode.UNAUTHORIZED : ErrorCode.INTERNAL_ERROR,
    });
  }
}
