import { prisma } from '../../database/prisma.js';
import type { NotificationType } from '@prisma/client';
import type { ListNotificationsQuery } from './notifications.schemas.js';

export interface NotificationPayload {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}

/**
 * Fire-and-forget helper — call from other services to create a notification.
 * Errors are swallowed so they never break the originating operation.
 */
export async function createNotification(payload: NotificationPayload): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: payload.userId,
        type: payload.type,
        title: payload.title,
        body: payload.body ?? null,
        metadata: payload.link ? { link: payload.link } : undefined,
      },
    });
  } catch {
    // Non-critical — log silently
  }
}

export const notificationsService = {
  async list(userId: string, query: ListNotificationsQuery) {
    const where = {
      userId,
      ...(query.unreadOnly ? { readAt: null } : {}),
    };
    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit,
    });
    return notifications.map((n) => ({
      ...n,
      isRead: n.readAt !== null,
      link: (n.metadata as { link?: string } | null)?.link ?? null,
    }));
  },

  async unreadCount(userId: string): Promise<number> {
    return prisma.notification.count({ where: { userId, readAt: null } });
  },

  async markRead(userId: string, notificationId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
  },

  async markAllRead(userId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  },

  async delete(userId: string, notificationId: string): Promise<void> {
    await prisma.notification.deleteMany({
      where: { id: notificationId, userId },
    });
  },
};
