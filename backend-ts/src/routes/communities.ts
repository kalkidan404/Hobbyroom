import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { serializeCommunity, serializeUserSummary } from '../utils/serializers.js';

export const communitiesRouter = Router();

function slugify(text: string): string {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'community';
}

async function getBlockedIdsFor(userId?: number | null): Promise<number[]> {
  if (!userId) return [];
  const rows = await prisma.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

const COMMUNITY_INCLUDE = {
  hobby: { include: { category: true } },
  members: { select: { userId: true } },
  _count: { select: { members: true } },
};

async function findCommunityBySlugOrId(slugOrId: string) {
  const raw = String(slugOrId || '').trim();
  if (!raw) return null;
  const bySlug = await prisma.community.findUnique({
    where: { slug: raw },
    include: {
      ...COMMUNITY_INCLUDE,
      moderators: { select: { userId: true } },
    },
  });
  if (bySlug) return bySlug;
  if (/^\d+$/.test(raw)) {
    return prisma.community.findUnique({
      where: { id: Number(raw) },
      include: {
        ...COMMUNITY_INCLUDE,
        moderators: { select: { userId: true } },
      },
    });
  }
  return null;
}

async function canModerateCommunity(
  community: { id: number; createdBy: number | null; moderators?: { userId: number }[] },
  user: { id: number; role: string },
): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (community.createdBy === user.id) return true;
  if (community.moderators?.some((m) => m.userId === user.id)) return true;
  const mod = await prisma.communityModerator.findUnique({
    where: { communityId_userId: { communityId: community.id, userId: user.id } },
  });
  return Boolean(mod);
}

communitiesRouter.get('/communities', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const categorySlug = String(req.query.category || '').trim();
    const hobbySlug = String(req.query.hobby || '').trim();
    const q = String(req.query.q || '').trim();
    const tab = String(req.query.tab || 'popular').trim();
    const sort = String(req.query.sort || 'recommended').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 18)), 50);

    let categoryId: number | undefined;
    if (categorySlug) {
      const cat = await prisma.category.findUnique({ where: { slug: categorySlug } });
      if (!cat) {
        return ok(res, [], 200, { page, per_page: perPage, total: 0, pages: 0, has_next: false });
      }
      categoryId = cat.id;
    }

    let hobbyId: number | undefined;
    if (hobbySlug) {
      const h = await prisma.hobby.findUnique({ where: { slug: hobbySlug } });
      if (!h) {
        return ok(res, [], 200, { page, per_page: perPage, total: 0, pages: 0, has_next: false });
      }
      hobbyId = h.id;
    }

    const where = {
      ...(hobbyId !== undefined
        ? { hobbyId }
        : categoryId !== undefined
          ? { hobby: { categoryId } }
          : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const orderBy =
      tab === 'new' || sort === 'newest'
        ? [{ createdAt: 'desc' as const }]
        : tab === 'popular' || sort === 'popular'
          ? [{ members: { _count: 'desc' as const } }, { createdAt: 'desc' as const }]
          : [{ isFeatured: 'desc' as const }, { createdAt: 'desc' as const }];

    const [total, communities] = await Promise.all([
      prisma.community.count({ where }),
      prisma.community.findMany({
        where,
        include: COMMUNITY_INCLUDE,
        orderBy,
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      communities.map((c) => serializeCommunity(c, currentUserId)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.get('/communities/my', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const memberships = await prisma.communityMember.findMany({
      where: { userId },
      include: {
        community: {
          include: COMMUNITY_INCLUDE,
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    return ok(
      res,
      memberships
        .filter((m) => m.community !== null)
        .map((m) => serializeCommunity(m.community, userId)),
    );
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.post('/communities', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const hobbyId = Number(body.hobby_id);

    if (name.length < 2) {
      return errorResponse(
        res,
        'VALIDATION_ERROR',
        'Community name must be at least 2 characters.',
      );
    }
    if (!Number.isInteger(hobbyId) || hobbyId <= 0) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Valid hobby_id is required.');
    }

    const hobby = await prisma.hobby.findUnique({ where: { id: hobbyId } });
    if (!hobby) {
      return errorResponse(res, 'NOT_FOUND', 'Hobby not found.', 404);
    }

    const slug = (typeof body.slug === 'string' && body.slug.trim() ? slugify(body.slug) : slugify(name)).slice(0, 120);
    const existing = await prisma.community.findUnique({ where: { slug } });
    if (existing) {
      return errorResponse(res, 'CONFLICT', 'A community with this slug already exists.', 409);
    }

    const isFeatured = req.user!.role === 'admin' && Boolean(body.is_featured);

    const community = await prisma.community.create({
      data: {
        hobbyId,
        name: name.slice(0, 120),
        slug,
        description: String(body.description || '').trim(),
        coverUrl: body.cover_url || null,
        rules: String(body.rules || '').trim(),
        isFeatured,
        createdBy: req.user!.id,
        members: {
          create: { userId: req.user!.id },
        },
        moderators: {
          create: { userId: req.user!.id },
        },
      },
      include: COMMUNITY_INCLUDE,
    });

    return created(res, serializeCommunity(community, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.get('/communities/:slug', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }
    const currentUserId = req.user?.id ?? null;
    return ok(res, serializeCommunity(community, currentUserId));
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.put('/communities/:slug', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }
    if (!(await canModerateCommunity(community, req.user!))) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot modify this community.', 403);
    }

    const body = req.body ?? {};
    if (typeof body.name === 'string' && body.name.trim().length < 2) {
      return errorResponse(
        res,
        'VALIDATION_ERROR',
        'Community name must be at least 2 characters.',
      );
    }

    const updated = await prisma.community.update({
      where: { id: community.id },
      data: {
        ...(typeof body.name === 'string' && body.name.trim()
          ? { name: body.name.trim().slice(0, 120) }
          : {}),
        ...('description' in body ? { description: String(body.description || '').trim() } : {}),
        ...('cover_url' in body ? { coverUrl: body.cover_url || null } : {}),
        ...('rules' in body ? { rules: String(body.rules || '').trim() } : {}),
        ...(req.user!.role === 'admin' && 'is_featured' in body
          ? { isFeatured: Boolean(body.is_featured) }
          : {}),
      },
      include: COMMUNITY_INCLUDE,
    });

    return ok(res, serializeCommunity(updated, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.delete('/communities/:slug', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }
    if (community.createdBy !== req.user!.id && req.user!.role !== 'admin') {
      return errorResponse(res, 'FORBIDDEN', 'Only the community owner or an admin can delete this community.', 403);
    }

    await prisma.community.delete({ where: { id: community.id } });
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.post('/communities/:slug/join', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }

    await prisma.communityMember.upsert({
      where: {
        communityId_userId: { communityId: community.id, userId: req.user!.id },
      },
      create: { communityId: community.id, userId: req.user!.id },
      update: {},
    });

    const refreshed = await prisma.community.findUniqueOrThrow({
      where: { id: community.id },
      include: COMMUNITY_INCLUDE,
    });

    return ok(res, serializeCommunity(refreshed, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.delete('/communities/:slug/join', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }

    await prisma.communityMember.deleteMany({
      where: { communityId: community.id, userId: req.user!.id },
    });

    const refreshed = await prisma.community.findUniqueOrThrow({
      where: { id: community.id },
      include: COMMUNITY_INCLUDE,
    });

    return ok(res, serializeCommunity(refreshed, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.get('/communities/:slug/members', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }

    const currentUserId = req.user?.id ?? null;
    const blockedIds = await getBlockedIdsFor(currentUserId);
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 24)), 50);

    const where = {
      communityId: community.id,
      ...(blockedIds.length > 0 ? { userId: { notIn: blockedIds } } : {}),
      user: {
        is: {
          isActive: true,
          isSuspended: false,
          OR: [
            ...(currentUserId !== null ? [{ id: currentUserId }] : []),
            { NOT: { profile: { is: { profileVisibility: 'private' } } } },
          ],
        },
      },
    };

    const [total, items, moderators] = await Promise.all([
      prisma.communityMember.count({ where }),
      prisma.communityMember.findMany({
        where,
        include: {
          user: { include: { profile: true } },
        },
        orderBy: { joinedAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      prisma.communityModerator.findMany({
        where: { communityId: community.id },
        select: { userId: true },
      }),
    ]);

    const modIds = new Set(moderators.map((m) => m.userId));
    const pages = Math.ceil(total / perPage);

    return ok(
      res,
      items.map((m) => ({
        ...serializeUserSummary(m.user),
        joined_at: m.joinedAt.toISOString(),
        is_moderator: modIds.has(m.userId),
      })),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.get('/communities/:slug/moderators', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }

    const moderators = await prisma.communityModerator.findMany({
      where: {
        communityId: community.id,
        user: { is: { isActive: true, isSuspended: false } },
      },
      include: { user: { include: { profile: true } } },
      orderBy: { assignedAt: 'asc' },
    });

    return ok(
      res,
      moderators.map((m) => ({
        ...serializeUserSummary(m.user),
        assigned_at: m.assignedAt.toISOString(),
      })),
    );
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.post('/communities/:slug/moderators', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }
    if (community.createdBy !== req.user!.id && req.user!.role !== 'admin') {
      return errorResponse(
        res,
        'FORBIDDEN',
        'Only the community owner or an admin can assign moderators.',
        403,
      );
    }

    const targetUserId = Number(req.body?.user_id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Valid user_id is required.');
    }

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser || !targetUser.isActive || targetUser.isSuspended) {
      return errorResponse(res, 'NOT_FOUND', 'Target user not found or inactive.', 404);
    }

    await prisma.communityModerator.upsert({
      where: {
        communityId_userId: { communityId: community.id, userId: targetUserId },
      },
      create: { communityId: community.id, userId: targetUserId },
      update: {},
    });

    return created(res, { community_id: community.id, user_id: targetUserId, assigned: true });
  } catch (err) {
    return next(err);
  }
});

communitiesRouter.delete('/communities/:slug/moderators/:userId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const community = await findCommunityBySlugOrId(String(req.params.slug || ''));
    if (!community) {
      return errorResponse(res, 'NOT_FOUND', 'Community not found.', 404);
    }
    if (community.createdBy !== req.user!.id && req.user!.role !== 'admin') {
      return errorResponse(
        res,
        'FORBIDDEN',
        'Only the community owner or an admin can remove moderators.',
        403,
      );
    }

    const targetUserId = Number(req.params.userId);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Invalid user id.');
    }

    await prisma.communityModerator.deleteMany({
      where: { communityId: community.id, userId: targetUserId },
    });

    return ok(res, { community_id: community.id, user_id: targetUserId, removed: true });
  } catch (err) {
    return next(err);
  }
});
