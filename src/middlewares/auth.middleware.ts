import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

/** Requires a valid access token. Attaches `req.user`. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.header('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized('Missing access token'));
  }
  const claims = verifyAccessToken(token);
  req.user = { id: claims.sub, email: claims.email, role: claims.role };
  next();
}

/** Restrict to specific roles. Use AFTER `requireAuth`. */
export function requireRole(...roles: Array<'USER' | 'ADMIN'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role as 'USER' | 'ADMIN')) {
      return next(
        new ApiError(403, 'Insufficient permissions', { errorCode: ERROR_CODES.FORBIDDEN }),
      );
    }
    next();
  };
}
