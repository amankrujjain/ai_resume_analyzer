import type { Response } from 'express';
import { HTTP_STATUS, type HttpStatusCode } from '../constants/httpStatus.js';

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  requestId?: string;
  [key: string]: unknown;
}

export interface ApiSuccessBody<T> {
  success: true;
  message: string;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorBody {
  success: false;
  message: string;
  errorCode: string;
  errors: Array<{ field?: string; message: string; code?: string }>;
  meta?: ApiMeta;
}

/**
 * Send a standardized success response.
 */
export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'OK',
  statusCode: HttpStatusCode = HTTP_STATUS.OK,
  meta?: ApiMeta,
): Response<ApiSuccessBody<T>> {
  const requestId = res.locals.requestId as string | undefined;
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta: { ...(meta ?? {}), ...(requestId ? { requestId } : {}) },
  });
}
