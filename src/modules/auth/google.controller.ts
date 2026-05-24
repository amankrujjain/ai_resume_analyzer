import type { CookieOptions, Request, Response } from 'express';
import { env, isProd } from '../../config/env.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { createOAuthState, verifyOAuthState } from '../../utils/oauthState.js';
import {
  REFRESH_COOKIE_NAME,
  refreshCookieOptions,
} from '../../utils/cookies.js';
import { googleOAuthService } from './google.service.js';

const OAUTH_STATE_COOKIE = 'oauth_state';
const STATE_TTL_MS = 10 * 60 * 1000;

function stateCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: STATE_TTL_MS,
  };
}

function clearStateCookieOptions(): CookieOptions {
  return { ...stateCookieOptions(), maxAge: 0 };
}

function contextFromRequest(req: Request) {
  return {
    userAgent: req.header('user-agent') ?? null,
    ipAddress: req.ip ?? null,
  };
}

function frontendCallbackUrl(params: Record<string, string>): string {
  const url = new URL(env.GOOGLE_OAUTH_REDIRECT_PATH, env.FRONTEND_URL);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

export const googleOAuthController = {
  start: asyncHandler(async (_req: Request, res: Response) => {
    if (!googleOAuthService.isEnabled()) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Google OAuth is not configured', { errorCode: ERROR_CODES.OAUTH_DISABLED });
    }
    const state = createOAuthState();
    res.cookie(OAUTH_STATE_COOKIE, state, stateCookieOptions());
    res.redirect(googleOAuthService.buildAuthUrl(state));
  }),

  callback: asyncHandler(async (req: Request, res: Response) => {
    const cookieState = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;
    res.cookie(OAUTH_STATE_COOKIE, '', clearStateCookieOptions());

    const errorParam = typeof req.query.error === 'string' ? req.query.error : null;
    if (errorParam) {
      return res.redirect(frontendCallbackUrl({ status: 'error', reason: errorParam }));
    }

    const code = typeof req.query.code === 'string' ? req.query.code : null;
    const state = typeof req.query.state === 'string' ? req.query.state : null;

    if (!code || !state) {
      return res.redirect(frontendCallbackUrl({ status: 'error', reason: 'missing_params' }));
    }
    if (!verifyOAuthState(state, cookieState)) {
      return res.redirect(frontendCallbackUrl({ status: 'error', reason: 'invalid_state' }));
    }

    try {
      const profile = await googleOAuthService.exchangeCodeForUser(code);
      const session = await googleOAuthService.signIn(profile, contextFromRequest(req));
      res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, refreshCookieOptions());
      return res.redirect(frontendCallbackUrl({ status: 'success' }));
    } catch (err) {
      const reason =
        err instanceof ApiError ? err.errorCode ?? 'oauth_failed' : 'oauth_failed';
      return res.redirect(frontendCallbackUrl({ status: 'error', reason }));
    }
  }),
};
