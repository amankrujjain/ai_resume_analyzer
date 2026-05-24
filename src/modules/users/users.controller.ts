import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { usersService } from './users.service.js';
import { REFRESH_COOKIE_NAME, clearRefreshCookieOptions } from '../../utils/cookies.js';
import type { ChangePasswordDto, UpdateProfileDto } from './users.schemas.js';

export const usersController = {
  me: asyncHandler(async (req: Request, res: Response) => {
    const user = await usersService.getProfile(req.user!.id);
    sendSuccess(res, user);
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    const user = await usersService.updateProfile(req.user!.id, req.body as UpdateProfileDto);
    sendSuccess(res, user, 'Profile updated');
  }),

  changePassword: asyncHandler(async (req: Request, res: Response) => {
    await usersService.changePassword(req.user!.id, req.body as ChangePasswordDto);
    res.cookie(REFRESH_COOKIE_NAME, '', clearRefreshCookieOptions());
    sendSuccess(res, null, 'Password updated. Please sign in again.');
  }),

  stats: asyncHandler(async (req: Request, res: Response) => {
    const stats = await usersService.getStats(req.user!.id);
    sendSuccess(res, stats);
  }),

  activity: asyncHandler(async (req: Request, res: Response) => {
    const items = await usersService.getActivity(req.user!.id);
    sendSuccess(res, items);
  }),

  deleteMe: asyncHandler(async (req: Request, res: Response) => {
    await usersService.deleteAccount(req.user!.id);
    res.cookie(REFRESH_COOKIE_NAME, '', clearRefreshCookieOptions());
    sendSuccess(res, null, 'Account deleted');
  }),
};
