import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { ApiError } from '../utils/ApiError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { logger } from '../config/logger.js';
import { isProd } from '../config/env.js';
import type { ApiErrorBody } from '../utils/ApiResponse.js';

/**
 * Centralized error handler. Normalizes all errors into the standard
 * { success: false, message, errorCode, errors } shape.
 */
export const errorMiddleware: ErrorRequestHandler = (err, req, res, _next) => {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof ZodError) {
    apiError = ApiError.validation(
      'Validation failed',
      err.issues.map((i) => ({ field: i.path.join('.'), message: i.message, code: i.code })),
    );
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    apiError = mapPrismaError(err);
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    apiError = ApiError.badRequest('Invalid database query');
  } else {
    apiError = ApiError.internal(
      err instanceof Error ? err.message : 'Unexpected error',
      err,
    );
  }

  const requestId = res.locals.requestId as string | undefined;

  // Log full stack server-side; never leak it to clients.
  const logPayload = {
    requestId,
    method: req.method,
    url: req.originalUrl,
    statusCode: apiError.statusCode,
    errorCode: apiError.errorCode,
    err,
  };
  if (apiError.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR || !apiError.isOperational) {
    logger.error(logPayload, apiError.message);
  } else {
    logger.warn(logPayload, apiError.message);
  }

  const body: ApiErrorBody = {
    success: false,
    message: apiError.message,
    errorCode: apiError.errorCode,
    errors: apiError.errors,
    meta: requestId ? { requestId } : undefined,
  };

  // Don't leak internal messages in production for 5xx responses.
  if (isProd && apiError.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    body.message = 'Internal server error';
  }

  res.status(apiError.statusCode).json(body);
};

function mapPrismaError(err: Prisma.PrismaClientKnownRequestError): ApiError {
  switch (err.code) {
    case 'P2002': {
      const target = (err.meta?.target as string[] | string | undefined) ?? 'field';
      const fieldName = Array.isArray(target) ? target.join(', ') : target;
      return ApiError.conflict(`Duplicate value for ${fieldName}`);
    }
    case 'P2025':
      return ApiError.notFound('Record not found');
    case 'P2003':
      return ApiError.badRequest('Foreign key constraint failed');
    default:
      return new ApiError(HTTP_STATUS.BAD_REQUEST, 'Database request failed', {
        errorCode: ERROR_CODES.BAD_REQUEST,
      });
  }
}
