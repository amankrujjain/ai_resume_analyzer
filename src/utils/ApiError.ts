import { HTTP_STATUS, type HttpStatusCode } from '../constants/httpStatus.js';
import { ERROR_CODES, type ErrorCode } from '../constants/errorCodes.js';

export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

/**
 * Base application error. All thrown errors should extend or use this class
 * so the global error middleware can produce a structured response.
 */
export class ApiError extends Error {
  public readonly statusCode: HttpStatusCode;
  public readonly errorCode: ErrorCode;
  public readonly errors: ApiErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    statusCode: HttpStatusCode,
    message: string,
    options: {
      errorCode?: ErrorCode;
      errors?: ApiErrorDetail[];
      isOperational?: boolean;
      cause?: unknown;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errorCode = options.errorCode ?? ERROR_CODES.INTERNAL_ERROR;
    this.errors = options.errors ?? [];
    this.isOperational = options.isOperational ?? true;
    if (options.cause) (this as { cause?: unknown }).cause = options.cause;
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message = 'Bad request', errors?: ApiErrorDetail[]) {
    return new ApiError(HTTP_STATUS.BAD_REQUEST, message, {
      errorCode: ERROR_CODES.BAD_REQUEST,
      errors,
    });
  }

  static unauthorized(message = 'Unauthorized', errorCode: ErrorCode = ERROR_CODES.UNAUTHORIZED) {
    return new ApiError(HTTP_STATUS.UNAUTHORIZED, message, { errorCode });
  }

  static forbidden(message = 'Forbidden') {
    return new ApiError(HTTP_STATUS.FORBIDDEN, message, { errorCode: ERROR_CODES.FORBIDDEN });
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(HTTP_STATUS.NOT_FOUND, message, { errorCode: ERROR_CODES.NOT_FOUND });
  }

  static conflict(message: string, errorCode: ErrorCode = ERROR_CODES.BAD_REQUEST) {
    return new ApiError(HTTP_STATUS.CONFLICT, message, { errorCode });
  }

  static validation(message = 'Validation failed', errors: ApiErrorDetail[] = []) {
    return new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, message, {
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      errors,
    });
  }

  static internal(message = 'Internal server error', cause?: unknown) {
    return new ApiError(HTTP_STATUS.INTERNAL_SERVER_ERROR, message, {
      errorCode: ERROR_CODES.INTERNAL_ERROR,
      isOperational: false,
      cause,
    });
  }
}
