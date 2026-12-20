import { Router } from 'express';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { canViewPost } from './posts.js';
import { canViewRecord } from './spaces.js';

export const reportsRouter = Router();

const ALLOWED_REPORT_TARGETS = new Set([
  'post',
  'comment',
  'user',
  'resource',
  'record',
  'record_comment',
]);

reportsRouter.get('/settings', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      include: { profile: true },
    });
    const p = user.profile;
    return ok(res, {
      email: user.email,
      username: user.username,
      full_name: p?.fullName ?? user.username,
      bio: p?.bio ?? '',
      location: p?.location ?? '',
      profile_visibility: p?.profileVisibility ?? 'public',
      allow_messages_from: p?.allowMessagesFrom ?? 'everyone',
      notify_likes: p?.notifyLikes ?? true,
      notify_comments: p?.notifyComments ?? true,
      notify_followers: p?.notifyFollowers ?? true,
      notify_messages: p?.notifyMessages ?? true,
      notify_challenges: p?.notifyChallenges ?? true,
    });
  } catch (err) {
    return next(err);
  }
});

reportsRouter.put('/settings', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body ?? {};
    const existing = await prisma.userProfile.findUnique({ where: { userId } });

    const profileVisibility = ['public', 'followers', 'private'].includes(body.profile_visibility)
      ? String(body.profile_visibility)
      : existing?.profileVisibility ?? 'public';

    const allowMessagesFrom = ['everyone', 'following', 'none'].includes(body.allow_messages_from)
      ? String(body.allow_messages_from)
      : existing?.allowMessagesFrom ?? 'everyone';

    await prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        fullName:
          typeof body.full_name === 'string' && body.full_name.trim()
            ? body.full_name.trim().slice(0, 120)
            : req.user!.username,
        bio: typeof body.bio === 'string' ? body.bio.trim() : '',
        location: typeof body.location === 'string' ? body.location.trim().slice(0, 120) : '',
        profileVisibility,
        allowMessagesFrom,
        notifyLikes: 'notify_likes' in body ? Boolean(body.notify_likes) : true,
        notifyComments: 'notify_comments' in body ? Boolean(body.notify_comments) : true,
        notifyFollowers: 'notify_followers' in body ? Boolean(body.notify_followers) : true,
        notifyMessages: 'notify_messages' in body ? Boolean(body.notify_messages) : true,
        notifyChallenges: 'notify_challenges' in body ? Boolean(body.notify_challenges) : true,
      },
      update: {
        ...(typeof body.full_name === 'string' && body.full_name.trim()
          ? { fullName: body.full_name.trim().slice(0, 120) }
          : {}),
        ...(typeof body.bio === 'string' ? { bio: body.bio.trim() } : {}),
        ...(typeof body.location === 'string'
          ? { location: body.location.trim().slice(0, 120) }
          : {}),
        profileVisibility,
        allowMessagesFrom,
        ...('notify_likes' in body ? { notifyLikes: Boolean(body.notify_likes) } : {}),
        ...('notify_comments' in body ? { notifyComments: Boolean(body.notify_comments) } : {}),
        ...('notify_followers' in body ? { notifyFollowers: Boolean(body.notify_followers) } : {}),
        ...('notify_messages' in body ? { notifyMessages: Boolean(body.notify_messages) } : {}),
        ...('notify_challenges' in body
          ? { notifyChallenges: Boolean(body.notify_challenges) }
          : {}),
      },
    });

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true },
    });
    const p = user.profile!;
    return ok(res, {
      email: user.email,
      username: user.username,
      full_name: p.fullName,
      bio: p.bio,
      location: p.location,
      profile_visibility: p.profileVisibility,
      allow_messages_from: p.allowMessagesFrom,
      notify_likes: p.notifyLikes,
      notify_comments: p.notifyComments,
      notify_followers: p.notifyFollowers,
      notify_messages: p.notifyMessages,
      notify_challenges: p.notifyChallenges,
    });
  } catch (err) {
    return next(err);
  }
});

reportsRouter.put(
  '/settings/password',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const currentPw = String(req.body?.current_password || '');
      const newPw = String(req.body?.new_password || '');

      const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
      const valid = await verifyPassword(currentPw, user.passwordHash);
      if (!valid) {
        return errorResponse(res, 'INVALID_CREDENTIALS', 'Current password is incorrect.', 400);
      }
      if (newPw.length < 8) {
        return errorResponse(
          res,
          'VALIDATION_ERROR',
          'New password must be at least 8 characters.',
        );
      }

      const passwordHash = await hashPassword(newPw);
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
      return ok(res, { message: 'Password changed successfully.' });
    } catch (err) {
      return next(err);
    }
  },
);

reportsRouter.post('/reports', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const targetType = String(body.target_type || '').trim();
    const targetId = Number(body.target_id);
    const reason = String(body.reason || '').trim();
    const details = String(body.details || '').trim();
    let communityId = body.community_id ? Number(body.community_id) : null;

    if (!ALLOWED_REPORT_TARGETS.has(targetType) || !Number.isInteger(targetId) || targetId <= 0 || !reason) {
      return errorResponse(
        res,
        'VALIDATION_ERROR',
        'Valid target_type, target_id, and reason are required.',
      );
    }

    if (targetType === 'user') {
      if (targetId === req.user!.id) {
        return errorResponse(res, 'VALIDATION_ERROR', 'You cannot report yourself.');
      }
      const targetUser = await prisma.user.findFirst({
        where: { id: targetId, isActive: true },
      });
      if (!targetUser) {
        return errorResponse(res, 'NOT_FOUND', 'Reported user not found.', 404);
      }
    } else if (targetType === 'post') {
      const post = await prisma.post.findUnique({ where: { id: targetId } });
      if (!post || !(await canViewPost(post, req.user!.id))) {
        return errorResponse(res, 'NOT_FOUND', 'Reported post not found.', 404);
      }
      if (!communityId && post.communityId) {
        communityId = post.communityId;
      }
    } else if (targetType === 'comment') {
      const comment = await prisma.comment.findUnique({
        where: { id: targetId },
        include: { post: true },
      });
      if (!comment || comment.isRemoved || !comment.post || !(await canViewPost(comment.post, req.user!.id))) {
        return errorResponse(res, 'NOT_FOUND', 'Reported comment not found.', 404);
      }
      if (!communityId && comment.post.communityId) {
        communityId = comment.post.communityId;
      }
    } else if (targetType === 'record') {
      const rec = await prisma.hobbyRecord.findUnique({
        where: { id: targetId },
        include: { hobbySpace: { select: { userId: true, visibility: true } } },
      });
      if (!rec || !(await canViewRecord(rec, req.user!.id))) {
        return errorResponse(res, 'NOT_FOUND', 'Reported record not found.', 404);
      }
    } else if (targetType === 'record_comment') {
      const rc = await prisma.recordComment.findUnique({
        where: { id: targetId },
        include: {
          record: { include: { hobbySpace: { select: { userId: true, visibility: true } } } },
        },
      });
      if (!rc || rc.isRemoved || !rc.record || !(await canViewRecord(rc.record, req.user!.id))) {
        return errorResponse(res, 'NOT_FOUND', 'Reported comment not found.', 404);
      }
    } else if (targetType === 'resource') {
      const resource = await prisma.resource.findUnique({ where: { id: targetId } });
      if (!resource) {
        return errorResponse(res, 'NOT_FOUND', 'Reported resource not found.', 404);
      }
      if (!communityId && resource.communityId) {
        communityId = resource.communityId;
      }
    }

    const existingPending = await prisma.report.findFirst({
      where: {
        reporterId: req.user!.id,
        targetType,
        targetId,
        status: 'pending',
      },
    });
    if (existingPending) {
      return errorResponse(
        res,
        'CONFLICT',
        'You have already submitted a pending report for this content.',
        409,
      );
    }

    const report = await prisma.report.create({
      data: {
        reporterId: req.user!.id,
        targetType,
        targetId,
        communityId,
        reason: reason.slice(0, 120),
        details,
      },
    });

    return created(res, { id: report.id, status: report.status });
  } catch (err) {
    return next(err);
  }
});

reportsRouter.get('/reports/my', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const reports = await prisma.report.findMany({
      where: { reporterId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return ok(
      res,
      reports.map((r) => ({
        id: r.id,
        target_type: r.targetType,
        target_id: r.targetId,
        community_id: r.communityId,
        reason: r.reason,
        details: r.details,
        status: r.status,
        resolution_note: r.resolutionNote,
        created_at: r.createdAt.toISOString(),
        resolved_at: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      })),
    );
  } catch (err) {
    return next(err);
  }
});
