import type { NextFunction, Request, Response } from 'express';
import { nanoid } from 'nanoid';

export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Attaches a unique request ID per request. Reuses inbound `x-request-id`
 * header if present (useful for distributed tracing).
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(REQUEST_ID_HEADER);
  const id = incoming && incoming.length <= 128 ? incoming : nanoid(16);
  res.locals.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
}
