import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { errorResponse, ok } from '../utils/responses.js';
import { serializeNotification } from '../utils/serializers.js';
import { canViewPost } from './posts.js';
import { canViewRecord } from './spaces.js';

export const notificationsRouter = Router();

async function isNotificationTargetAccessible(
  notif: { entityType: string | null; entityId: number | null },
  userId: number,
): Promise<boolean> {
  if (!notif.entityType || !notif.entityId) return true;

  if (notif.entityType === 'record') {
    const rec = await prisma.hobbyRecord.findUnique({
      where: { id: notif.entityId },
      include: { hobbySpace: { select: { userId: true, visibility: true } } },
    });
    if (!rec) return false;
    return canViewRecord(rec, userId);
  }

  if (notif.entityType === 'post') {
    const post = await prisma.post.findUnique({
      where: { id: notif.entityId },
      select: { authorId: true, communityId: true, visibility: true, isRemoved: true },
    });
    if (!post) return false;
    return canViewPost(post, userId);
  }

  return true;
}

notificationsRouter.get('/notifications', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const filter = String(req.query.filter || 'all').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 50)), 100);

    const where = {
      recipientId: userId,
      ...(filter === 'unread' ? { isRead: false } : {}),
    };

    const [total, rawItems, unreadCount] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.findMany({
        where,
        include: { actor: { include: { profile: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      prisma.notification.count({ where: { recipientId: userId, isRead: false } }),
    ]);

    const visibleItems = [];
    for (const item of rawItems) {
      if (await isNotificationTargetAccessible(item, userId)) {
        visibleItems.push(serializeNotification(item));
      }
    }

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      {
        items: visibleItems,
        unread_count: unreadCount,
      },
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.get(
  '/notifications/unread-count',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const unreadCount = await prisma.notification.count({
        where: { recipientId: req.user!.id, isRead: false },
      });
      return ok(res, { unread_count: unreadCount });
    } catch (err) {
      return next(err);
    }
  },
);

notificationsRouter.post(
  '/notifications/:id/read',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const notifId = Number(req.params.id);
      const notif = Number.isInteger(notifId)
        ? await prisma.notification.findFirst({
            where: { id: notifId, recipientId: req.user!.id },
          })
        : null;

      if (!notif) {
        return errorResponse(res, 'NOT_FOUND', 'Notification not found.', 404);
      }

      const updated = await prisma.notification.update({
        where: { id: notif.id },
        data: { isRead: true },
        include: { actor: { include: { profile: true } } },
      });
      return ok(res, serializeNotification(updated));
    } catch (err) {
      return next(err);
    }
  },
);

notificationsRouter.post(
  '/notifications/read-all',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await prisma.notification.updateMany({
        where: { recipientId: req.user!.id, isRead: false },
        data: { isRead: true },
      });
      return ok(res, { marked_all: true });
    } catch (err) {
      return next(err);
    }
  },
);

notificationsRouter.delete(
  '/notifications/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const notifId = Number(req.params.id);
      const notif = Number.isInteger(notifId)
        ? await prisma.notification.findFirst({
            where: { id: notifId, recipientId: req.user!.id },
          })
        : null;

      if (!notif) {
        return errorResponse(res, 'NOT_FOUND', 'Notification not found.', 404);
      }

      await prisma.notification.delete({ where: { id: notif.id } });
      return ok(res, { deleted: true });
    } catch (err) {
      return next(err);
    }
  },
);
