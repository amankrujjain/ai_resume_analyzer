import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { authService } from './auth.service.js';
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookieOptions,
  refreshCookieOptions,
} from '../../utils/cookies.js';
import type {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendVerifyDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './auth.schemas.js';

function contextFromRequest(req: Request) {
  return {
    userAgent: req.header('user-agent') ?? null,
    ipAddress: req.ip ?? null,
  };
}

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const session = await authService.register(req.body as RegisterDto, contextFromRequest(req));
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, refreshCookieOptions());
    sendSuccess(
      res,
      { user: session.user, accessToken: session.accessToken },
      'Account created',
      HTTP_STATUS.CREATED,
    );
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const session = await authService.login(req.body as LoginDto, contextFromRequest(req));
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, refreshCookieOptions());
    sendSuccess(
      res,
      { user: session.user, accessToken: session.accessToken },
      'Signed in',
    );
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const { accessToken, refreshToken, user } = await authService.refresh(
      raw,
      contextFromRequest(req),
    );
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
    sendSuccess(res, { accessToken, user }, 'Token refreshed');
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await authService.logout(raw);
    res.cookie(REFRESH_COOKIE_NAME, '', clearRefreshCookieOptions());
    sendSuccess(res, null, 'Signed out');
  }),

  logoutAll: asyncHandler(async (req: Request, res: Response) => {
    const count = await authService.logoutAll(req.user!.id);
    res.cookie(REFRESH_COOKIE_NAME, '', clearRefreshCookieOptions());
    sendSuccess(res, { revoked: count }, 'Signed out from all devices');
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.me(req.user!.id);
    sendSuccess(res, user);
  }),

  forgotPassword: asyncHandler(async (req: Request, res: Response) => {
    await authService.forgotPassword(req.body as ForgotPasswordDto);
    sendSuccess(res, null, 'If that email exists, a reset link has been sent');
  }),

  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    await authService.resetPassword(req.body as ResetPasswordDto);
    sendSuccess(res, null, 'Password reset successfully');
  }),

  verifyEmail: asyncHandler(async (req: Request, res: Response) => {
    await authService.verifyEmail(req.body as VerifyEmailDto);
    sendSuccess(res, null, 'Email verified');
  }),

  resendVerification: asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body as ResendVerifyDto;
    await authService.resendVerification(email);
    sendSuccess(res, null, 'If that email exists, a verification link has been sent');
  }),
};
