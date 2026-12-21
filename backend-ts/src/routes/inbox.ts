import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { normalizeStoredCloudinaryUrl } from '../services/storage.js';
import { createNotification } from '../utils/notifications.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { serializeMessage, serializeUserSummary } from '../utils/serializers.js';

export const inboxRouter = Router();

async function isBlockedBetween(userA: number, userB: number): Promise<boolean> {
  if (userA === userB) return false;
  const block = await prisma.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
    select: { id: true },
  });
  return Boolean(block);
}

inboxRouter.get('/inbox/conversations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const q = String(req.query.q || '').trim().toLowerCase();

    const memberships = await prisma.conversationMember.findMany({
      where: { userId },
      include: {
        conversation: {
          include: {
            members: {
              include: { user: { include: { profile: true } } },
            },
            messages: {
              include: { sender: { include: { profile: true } } },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    const results = memberships
      .map((m) => {
        const conv = m.conversation;
        const otherMember = conv.members.find((cm) => cm.userId !== userId) ?? null;
        const otherUser = otherMember?.user ?? null;
        const lastMsg = conv.messages.length > 0 ? conv.messages[conv.messages.length - 1] : null;
        let unreadCount = 0;
        for (const msg of conv.messages) {
          if (msg.senderId !== userId && (!m.lastReadAt || msg.createdAt > m.lastReadAt)) {
            unreadCount += 1;
          }
        }
        return {
          id: conv.id,
          participant: otherUser ? serializeUserSummary(otherUser) : null,
          last_message: lastMsg ? serializeMessage(lastMsg) : null,
          unread_count: unreadCount,
          updated_at: conv.updatedAt.toISOString(),
        };
      })
      .filter((item) => {
        if (!q) return true;
        const username = item.participant?.username?.toLowerCase() ?? '';
        const fullName = item.participant?.full_name?.toLowerCase() ?? '';
        return username.includes(q) || fullName.includes(q);
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

    return ok(res, results);
  } catch (err) {
    return next(err);
  }
});

inboxRouter.post('/inbox/conversations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const username = String(req.body?.recipient_username || '')
      .trim()
      .toLowerCase();

    if (!username) {
      return errorResponse(res, 'VALIDATION_ERROR', 'recipient_username is required.');
    }

    const target = await prisma.user.findFirst({
      where: { username, isActive: true },
      include: { profile: true },
    });
    if (!target || target.isSuspended) {
      return errorResponse(res, 'NOT_FOUND', 'Recipient not found.', 404);
    }
    if (target.id === user.id) {
      return errorResponse(
        res,
        'VALIDATION_ERROR',
        'Cannot start a conversation with yourself.',
      );
    }
    if (await isBlockedBetween(user.id, target.id)) {
      return errorResponse(res, 'FORBIDDEN', 'Messaging is unavailable with this user.', 403);
    }

    const allowFrom = target.profile?.allowMessagesFrom ?? 'everyone';
    if (allowFrom === 'none') {
      return errorResponse(res, 'FORBIDDEN', 'This user is not accepting messages.', 403);
    }
    if (allowFrom === 'following') {
      const targetFollowsUser = await prisma.follow.findUnique({
        where: {
          followerId_followingId: { followerId: target.id, followingId: user.id },
        },
      });
      if (!targetFollowsUser) {
        return errorResponse(
          res,
          'FORBIDDEN',
          'This user only accepts messages from people they follow.',
          403,
        );
      }
    }

    const [myConvs, targetConvs] = await Promise.all([
      prisma.conversationMember.findMany({
        where: { userId: user.id },
        select: { conversationId: true },
      }),
      prisma.conversationMember.findMany({
        where: { userId: target.id },
        select: { conversationId: true },
      }),
    ]);

    const targetSet = new Set(targetConvs.map((c) => c.conversationId));
    const shared = myConvs.find((c) => targetSet.has(c.conversationId));
    if (shared) {
      return ok(res, { id: shared.conversationId, participant: serializeUserSummary(target) });
    }

    const conv = await prisma.conversation.create({
      data: {
        members: {
          create: [
            { userId: user.id, lastReadAt: new Date() },
            { userId: target.id, lastReadAt: null },
          ],
        },
      },
    });

    return created(res, { id: conv.id, participant: serializeUserSummary(target) });
  } catch (err) {
    return next(err);
  }
});

inboxRouter.get('/inbox/conversations/:convId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const convId = Number(req.params.convId);
    if (!Number.isInteger(convId) || convId <= 0) {
      return errorResponse(res, 'NOT_FOUND', 'Conversation not found.', 404);
    }

    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
      include: {
        conversation: {
          include: {
            members: { include: { user: { include: { profile: true } } } },
          },
        },
      },
    });
    if (!member) {
      return errorResponse(res, 'FORBIDDEN', 'You do not have access to this conversation.', 403);
    }

    const other = member.conversation.members.find((m) => m.userId !== req.user!.id);
    return ok(res, {
      id: member.conversation.id,
      participant: other?.user ? serializeUserSummary(other.user) : null,
      updated_at: member.conversation.updatedAt.toISOString(),
    });
  } catch (err) {
    return next(err);
  }
});

inboxRouter.get(
  '/inbox/conversations/:convId/messages',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const convId = Number(req.params.convId);
      if (!Number.isInteger(convId) || convId <= 0) {
        return errorResponse(res, 'NOT_FOUND', 'Conversation not found.', 404);
      }

      const member = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
      });
      if (!member) {
        return errorResponse(res, 'FORBIDDEN', 'You do not have access to this conversation.', 403);
      }

      await prisma.conversationMember.update({
        where: { id: member.id },
        data: { lastReadAt: new Date() },
      });

      const hasPagination = 'page' in req.query || 'per_page' in req.query;
      const page = Math.max(1, Number(req.query.page || 1));
      const perPage = Math.min(Math.max(1, Number(req.query.per_page || 50)), 100);

      if (hasPagination) {
        const [total, messages] = await Promise.all([
          prisma.message.count({ where: { conversationId: convId } }),
          prisma.message.findMany({
            where: { conversationId: convId },
            include: { sender: { include: { profile: true } } },
            orderBy: { createdAt: 'asc' },
            skip: (page - 1) * perPage,
            take: perPage,
          }),
        ]);
        const pages = Math.ceil(total / perPage);
        return ok(
          res,
          messages.map((m) => serializeMessage(m)),
          200,
          { page, per_page: perPage, total, pages, has_next: page < pages },
        );
      }

      const messages = await prisma.message.findMany({
        where: { conversationId: convId },
        include: { sender: { include: { profile: true } } },
        orderBy: { createdAt: 'asc' },
      });
      return ok(res, messages.map((m) => serializeMessage(m)));
    } catch (err) {
      return next(err);
    }
  },
);

inboxRouter.post(
  '/inbox/conversations/:convId/messages',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const convId = Number(req.params.convId);
      if (!Number.isInteger(convId) || convId <= 0) {
        return errorResponse(res, 'NOT_FOUND', 'Conversation not found.', 404);
      }

      const member = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId: convId, userId: req.user!.id } },
      });
      if (!member) {
        return errorResponse(res, 'FORBIDDEN', 'You do not have access to this conversation.', 403);
      }

      const other = await prisma.conversationMember.findFirst({
        where: { conversationId: convId, userId: { not: req.user!.id } },
      });
      if (other && (await isBlockedBetween(req.user!.id, other.userId))) {
        return errorResponse(res, 'FORBIDDEN', 'Cannot send message to this user.', 403);
      }

      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      const rawAttachmentUrl =
        typeof req.body?.attachment_url === 'string' && req.body.attachment_url.trim()
          ? req.body.attachment_url.trim()
          : null;
      const attachmentUrl = normalizeStoredCloudinaryUrl(rawAttachmentUrl);

      if (!body && !attachmentUrl) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Message cannot be empty.');
      }

      const now = new Date();
      const [msg] = await prisma.$transaction([
        prisma.message.create({
          data: {
            conversationId: convId,
            senderId: req.user!.id,
            body,
            attachmentUrl,
          },
          include: { sender: { include: { profile: true } } },
        }),
        prisma.conversation.update({
          where: { id: convId },
          data: { updatedAt: now },
        }),
        prisma.conversationMember.update({
          where: { id: member.id },
          data: { lastReadAt: now },
        }),
      ]);

      if (other) {
        const profile = await prisma.userProfile.findUnique({ where: { userId: req.user!.id } });
        await createNotification({
          recipientId: other.userId,
          actorId: req.user!.id,
          notificationType: 'message',
          summary: `New message from ${profile?.fullName ?? req.user!.username}.`,
          entityType: 'conversation',
          entityId: convId,
        });
      }

      return created(res, serializeMessage(msg));
    } catch (err) {
      return next(err);
    }
  },
);

inboxRouter.put('/inbox/messages/:messageId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const messageId = Number(req.params.messageId);
    const msg = Number.isInteger(messageId)
      ? await prisma.message.findUnique({
          where: { id: messageId },
          include: { sender: { include: { profile: true } } },
        })
      : null;

    if (!msg) {
      return errorResponse(res, 'NOT_FOUND', 'Message not found.', 404);
    }
    if (msg.senderId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot edit this message.', 403);
    }

    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!body) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Message cannot be empty.');
    }

    const updated = await prisma.message.update({
      where: { id: msg.id },
      data: { body },
      include: { sender: { include: { profile: true } } },
    });
    return ok(res, serializeMessage(updated));
  } catch (err) {
    return next(err);
  }
});

inboxRouter.delete('/inbox/messages/:messageId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const messageId = Number(req.params.messageId);
    const msg = Number.isInteger(messageId)
      ? await prisma.message.findUnique({ where: { id: messageId } })
      : null;

    if (!msg) {
      return errorResponse(res, 'NOT_FOUND', 'Message not found.', 404);
    }
    if (msg.senderId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this message.', 403);
    }

    await prisma.message.delete({ where: { id: msg.id } });
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});
