import type { NextFunction, Request, Response } from 'express';

type AsyncHandler<TReq extends Request = Request> = (
  req: TReq,
  res: Response,
  next: NextFunction,
) => Promise<unknown> | unknown;

/**
 * Wraps an async route handler so thrown/rejected errors flow to the error middleware.
 */
export const asyncHandler =
  <TReq extends Request = Request>(fn: AsyncHandler<TReq>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req as TReq, res, next)).catch(next);
  };
