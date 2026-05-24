import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { notificationsService } from './notifications.service.js';
import type { ListNotificationsQuery } from './notifications.schemas.js';

export const notificationsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const items = await notificationsService.list(
      req.user!.id,
      req.query as unknown as ListNotificationsQuery,
    );
    sendSuccess(res, items);
  }),

  unreadCount: asyncHandler(async (req: Request, res: Response) => {
    const count = await notificationsService.unreadCount(req.user!.id);
    sendSuccess(res, { count });
  }),

  markRead: asyncHandler(async (req: Request, res: Response) => {
    await notificationsService.markRead(req.user!.id, req.params['id'] as string);
    sendSuccess(res, null, 'Marked as read');
  }),

  markAllRead: asyncHandler(async (req: Request, res: Response) => {
    await notificationsService.markAllRead(req.user!.id);
    sendSuccess(res, null, 'All notifications marked as read');
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    await notificationsService.delete(req.user!.id, req.params['id'] as string);
    sendSuccess(res, null, 'Notification deleted');
  }),
};
