import { Router } from 'express';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import {
  serializeCategory,
  serializeCommunity,
  serializeHobby,
  serializeUserSummary,
} from '../utils/serializers.js';

export const adminRouter = Router();

function slugify(text: string): string {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'item';
}

function recordAuditLog(
  actor: { id: number; username: string; role: string },
  action: string,
  entityType: string,
  entityId: number,
  details?: Record<string, unknown>,
) {
  logger.info(
    {
      audit: true,
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action,
      entityType,
      entityId,
      details: details ?? {},
      timestamp: new Date().toISOString(),
    },
    `Admin audit: ${action} on ${entityType}#${entityId}`,
  );
}

adminRouter.use(requireAuth);

adminRouter.get(
  '/stats',
  requireRole('admin', 'moderator'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      let pendingReportsWhere: Record<string, unknown> = { status: 'pending' };
      if (req.user!.role === 'moderator') {
        const mods = await prisma.communityModerator.findMany({
          where: { userId: req.user!.id },
          select: { communityId: true },
        });
        const commIds = mods.map((m) => m.communityId);
        pendingReportsWhere = { status: 'pending', communityId: { in: commIds } };
      }

      const [totalUsers, activeUsers, totalCommunities, totalPosts, pendingReports] =
        await Promise.all([
          prisma.user.count(),
          prisma.user.count({ where: { isActive: true, isSuspended: false } }),
          prisma.community.count(),
          prisma.post.count({ where: { isRemoved: false } }),
          prisma.report.count({ where: pendingReportsWhere }),
        ]);

      return ok(res, {
        total_users: totalUsers,
        active_users: activeUsers,
        total_communities: totalCommunities,
        total_posts: totalPosts,
        pending_reports: pendingReports,
      });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.get('/users', requireRole('admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 100)), 100);

    const where = q
      ? {
          OR: [
            { username: { contains: q, mode: 'insensitive' as const } },
            { email: { contains: q, mode: 'insensitive' as const } },
            { profile: { is: { fullName: { contains: q, mode: 'insensitive' as const } } } },
          ],
        }
      : {};

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: { profile: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      users.map((u) => ({
        ...serializeUserSummary(u),
        email: u.email,
        is_suspended: u.isSuspended,
        is_active: u.isActive,
      })),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

adminRouter.patch(
  '/users/:userId/suspend',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const targetId = Number(req.params.userId);
      const target = Number.isInteger(targetId)
        ? await prisma.user.findUnique({ where: { id: targetId } })
        : null;
      if (!target) {
        return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
      }
      if (target.id === req.user!.id) {
        return errorResponse(res, 'VALIDATION_ERROR', 'You cannot suspend yourself.');
      }
      if (target.role === 'admin') {
        return errorResponse(res, 'FORBIDDEN', 'Cannot suspend an administrator account.', 403);
      }

      await prisma.user.update({ where: { id: target.id }, data: { isSuspended: true } });
      recordAuditLog(req.user!, 'user.suspend', 'user', target.id);
      return ok(res, { id: target.id, is_suspended: true });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.patch(
  '/users/:userId/restore',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const targetId = Number(req.params.userId);
      const target = Number.isInteger(targetId)
        ? await prisma.user.findUnique({ where: { id: targetId } })
        : null;
      if (!target) {
        return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
      }

      await prisma.user.update({ where: { id: target.id }, data: { isSuspended: false } });
      recordAuditLog(req.user!, 'user.restore', 'user', target.id);
      return ok(res, { id: target.id, is_suspended: false });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.patch(
  '/users/:userId/role',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const targetId = Number(req.params.userId);
      const target = Number.isInteger(targetId)
        ? await prisma.user.findUnique({ where: { id: targetId } })
        : null;
      if (!target) {
        return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
      }
      if (target.id === req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'You cannot change your own role.', 403);
      }
      if (target.role === 'admin') {
        return errorResponse(
          res,
          'FORBIDDEN',
          'Cannot modify the role of a protected administrator account.',
          403,
        );
      }

      const role = String(req.body?.role || '').trim();
      if (!['user', 'moderator', 'admin'].includes(role)) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Invalid role.');
      }

      await prisma.user.update({ where: { id: target.id }, data: { role } });
      recordAuditLog(req.user!, 'user.role_change', 'user', target.id, {
        previousRole: target.role,
        newRole: role,
      });
      return ok(res, { id: target.id, role });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.post(
  '/categories',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Category name is required.');
      }
      const slug = slugify(name).slice(0, 100);
      const existing = await prisma.category.findUnique({ where: { slug } });
      if (existing) {
        return errorResponse(res, 'CONFLICT', 'Category already exists.', 409);
      }

      const cat = await prisma.category.create({
        data: {
          name: name.slice(0, 100),
          slug,
          description: String(req.body?.description || '').trim(),
          icon: String(req.body?.icon || 'sparkles').trim().slice(0, 64),
        },
        include: { _count: { select: { hobbies: true } } },
      });
      recordAuditLog(req.user!, 'category.create', 'category', cat.id, { slug });
      return created(res, serializeCategory(cat));
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.delete(
  '/categories/:catId',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const catId = Number(req.params.catId);
      const cat = Number.isInteger(catId)
        ? await prisma.category.findUnique({ where: { id: catId } })
        : null;
      if (!cat) {
        return errorResponse(res, 'NOT_FOUND', 'Category not found.', 404);
      }
      await prisma.category.delete({ where: { id: cat.id } });
      recordAuditLog(req.user!, 'category.delete', 'category', cat.id);
      return ok(res, { deleted: true });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.post('/hobbies', requireRole('admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const categoryId = Number(req.body?.category_id);
    if (!name || !Number.isInteger(categoryId) || categoryId <= 0) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Name and category_id are required.');
    }

    const cat = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!cat) {
      return errorResponse(res, 'NOT_FOUND', 'Category not found.', 404);
    }

    const slug = slugify(name).slice(0, 100);
    const existing = await prisma.hobby.findUnique({ where: { slug } });
    if (existing) {
      return errorResponse(res, 'CONFLICT', 'Hobby already exists.', 409);
    }

    const hobby = await prisma.hobby.create({
      data: {
        name: name.slice(0, 100),
        slug,
        categoryId,
        description: String(req.body?.description || '').trim(),
        coverUrl: req.body?.cover_url || null,
      },
      include: {
        category: true,
        _count: { select: { communities: true, userHobbies: true } },
      },
    });
    recordAuditLog(req.user!, 'hobby.create', 'hobby', hobby.id, { slug });
    return created(res, serializeHobby(hobby));
  } catch (err) {
    return next(err);
  }
});

adminRouter.delete(
  '/hobbies/:hobbyId',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const hobbyId = Number(req.params.hobbyId);
      const hobby = Number.isInteger(hobbyId)
        ? await prisma.hobby.findUnique({ where: { id: hobbyId } })
        : null;
      if (!hobby) {
        return errorResponse(res, 'NOT_FOUND', 'Hobby not found.', 404);
      }
      await prisma.hobby.delete({ where: { id: hobby.id } });
      recordAuditLog(req.user!, 'hobby.delete', 'hobby', hobby.id);
      return ok(res, { deleted: true });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.post(
  '/communities',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      const hobbyId = Number(req.body?.hobby_id);
      if (!name || !Number.isInteger(hobbyId) || hobbyId <= 0) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Name and hobby_id are required.');
      }

      const hobby = await prisma.hobby.findUnique({ where: { id: hobbyId } });
      if (!hobby) {
        return errorResponse(res, 'NOT_FOUND', 'Hobby not found.', 404);
      }

      const slug = slugify(name).slice(0, 120);
      const existing = await prisma.community.findUnique({ where: { slug } });
      if (existing) {
        return errorResponse(res, 'CONFLICT', 'Community already exists.', 409);
      }

      const comm = await prisma.community.create({
        data: {
          name: name.slice(0, 120),
          slug,
          hobbyId,
          description: String(req.body?.description || '').trim(),
          coverUrl: req.body?.cover_url || null,
          createdBy: req.user!.id,
        },
        include: {
          hobby: { include: { category: true } },
          members: { select: { userId: true } },
          _count: { select: { members: true } },
        },
      });
      recordAuditLog(req.user!, 'community.create', 'community', comm.id, { slug });
      return created(res, serializeCommunity(comm, req.user!.id));
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.post(
  '/communities/:commId/moderators',
  requireRole('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const commId = Number(req.params.commId);
      const targetId = Number(req.body?.user_id);
      const [comm, target] = await Promise.all([
        Number.isInteger(commId) ? prisma.community.findUnique({ where: { id: commId } }) : null,
        Number.isInteger(targetId) ? prisma.user.findUnique({ where: { id: targetId } }) : null,
      ]);
      if (!comm || !target) {
        return errorResponse(res, 'NOT_FOUND', 'Community or user not found.', 404);
      }

      await prisma.communityModerator.upsert({
        where: { communityId_userId: { communityId: comm.id, userId: target.id } },
        create: { communityId: comm.id, userId: target.id },
        update: {},
      });
      recordAuditLog(req.user!, 'community_moderator.assign', 'community', comm.id, {
        userId: target.id,
      });
      return ok(res, { assigned: true });
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.get(
  '/reports',
  requireRole('admin', 'moderator'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const status = String(req.query.status || 'pending').trim();
      const targetType = String(req.query.target_type || '').trim();
      const page = Math.max(1, Number(req.query.page || 1));
      const perPage = Math.min(Math.max(1, Number(req.query.per_page || 50)), 100);

      let communityScope: { in: number[] } | undefined;
      if (req.user!.role === 'moderator') {
        const mods = await prisma.communityModerator.findMany({
          where: { userId: req.user!.id },
          select: { communityId: true },
        });
        communityScope = { in: mods.map((m) => m.communityId) };
      }

      const where = {
        ...(status !== 'all' ? { status } : {}),
        ...(targetType ? { targetType } : {}),
        ...(communityScope ? { communityId: communityScope } : {}),
      };

      const [total, reports] = await Promise.all([
        prisma.report.count({ where }),
        prisma.report.findMany({
          where,
          include: { reporter: { include: { profile: true } } },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * perPage,
          take: perPage,
        }),
      ]);

      const pages = Math.ceil(total / perPage);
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
          reporter: r.reporter ? serializeUserSummary(r.reporter) : null,
          created_at: r.createdAt.toISOString(),
          resolved_at: r.resolvedAt ? r.resolvedAt.toISOString() : null,
        })),
        200,
        { page, per_page: perPage, total, pages, has_next: page < pages },
      );
    } catch (err) {
      return next(err);
    }
  },
);

adminRouter.patch(
  '/reports/:reportId',
  requireRole('admin', 'moderator'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const reportId = Number(req.params.reportId);
      const report = Number.isInteger(reportId)
        ? await prisma.report.findUnique({ where: { id: reportId } })
        : null;
      if (!report) {
        return errorResponse(res, 'NOT_FOUND', 'Report not found.', 404);
      }

      if (req.user!.role === 'moderator') {
        if (!report.communityId) {
          return errorResponse(
            res,
            'FORBIDDEN',
            'Community moderators cannot review platform-wide reports.',
            403,
          );
        }
        const assigned = await prisma.communityModerator.findUnique({
          where: {
            communityId_userId: { communityId: report.communityId, userId: req.user!.id },
          },
        });
        if (!assigned) {
          return errorResponse(
            res,
            'FORBIDDEN',
            'You are not an assigned moderator for this community.',
            403,
          );
        }
      }

      const action = String(req.body?.action || 'resolve').trim();
      if (!['resolve', 'dismiss'].includes(action)) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Action must be resolve or dismiss.');
      }
      if (report.status !== 'pending') {
        return errorResponse(
          res,
          'CONFLICT',
          `Report has already been ${report.status}.`,
          409,
        );
      }

      const newStatus = action === 'dismiss' ? 'dismissed' : 'resolved';
      const resolutionNote = String(req.body?.resolution_note || '').trim();
      const removeContent = Boolean(req.body?.remove_content);

      await prisma.report.update({
        where: { id: report.id },
        data: {
          status: newStatus,
          reviewedBy: req.user!.id,
          resolutionNote,
          resolvedAt: new Date(),
        },
      });

      if (removeContent) {
        if (report.targetType === 'post') {
          await prisma.post.updateMany({
            where: { id: report.targetId },
            data: { isRemoved: true },
          });
        } else if (report.targetType === 'comment') {
          await prisma.comment.updateMany({
            where: { id: report.targetId },
            data: { isRemoved: true },
          });
        } else if (report.targetType === 'record') {
          await prisma.hobbyRecord.updateMany({
            where: { id: report.targetId },
            data: { isRemoved: true },
          });
        } else if (report.targetType === 'record_comment') {
          await prisma.recordComment.updateMany({
            where: { id: report.targetId },
            data: { isRemoved: true },
          });
        }
      }

      recordAuditLog(req.user!, `report.${newStatus}`, 'report', report.id, {
        targetType: report.targetType,
        targetId: report.targetId,
        removeContent,
      });

      return ok(res, { id: report.id, status: newStatus });
    } catch (err) {
      return next(err);
    }
  },
);
