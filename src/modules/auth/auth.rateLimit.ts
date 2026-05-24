import rateLimit from 'express-rate-limit';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';

/** Strict limiter for auth-sensitive routes (login, register, forgot, reset). */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: (_req, res) => {
    res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
      success: false,
      message: 'Too many attempts. Please try again in a few minutes.',
      errorCode: ERROR_CODES.RATE_LIMITED,
      errors: [],
    });
  },
});
