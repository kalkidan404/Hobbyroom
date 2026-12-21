import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth.js';
import { normalizeStoredCloudinaryUrl, signCoverUrlIfNeeded } from '../services/storage.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import {
  serializeChallenge,
  serializeResource,
  serializeUserSummary,
} from '../utils/serializers.js';

export const challengesResourcesRouter = Router();

function slugify(text: string): string {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'challenge';
}

function isValidHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function getBlockedIdsFor(userId?: number | null): Promise<number[]> {
  if (!userId) return [];
  const rows = await prisma.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

async function isCommunityModOrAdmin(
  user: { id: number; role: string },
  communityId?: number | null,
): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (!communityId) return false;
  const mod = await prisma.communityModerator.findUnique({
    where: { communityId_userId: { communityId, userId: user.id } },
  });
  return Boolean(mod);
}

// -------------------- CHALLENGES --------------------

challengesResourcesRouter.get(
  '/challenges',
  optionalAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const currentUserId = req.user?.id ?? null;
      const tab = String(req.query.tab || 'featured').trim();
      const communitySlug = String(req.query.community || '').trim();

      let communityId: number | undefined;
      if (communitySlug) {
        const comm = await prisma.community.findUnique({ where: { slug: communitySlug } });
        if (!comm) return ok(res, []);
        communityId = comm.id;
      }

      const items = await prisma.challenge.findMany({
        where: { ...(communityId !== undefined ? { communityId } : {}) },
        include: {
          hobby: true,
          community: true,
          participants: { select: { userId: true } },
          savedChallenges:
            currentUserId !== null
              ? { where: { userId: currentUserId }, select: { userId: true } }
              : false,
        },
        orderBy: [{ isFeatured: 'desc' }, { startDate: 'desc' }],
      });

      const serialized = items.map((c) => serializeChallenge(c, currentUserId));

      let filtered = serialized;
      if (tab === 'featured') {
        const feat = serialized.filter((c) => c.is_featured);
        filtered = feat.length > 0 ? feat : serialized;
      } else if (tab === 'active' || tab === 'upcoming' || tab === 'completed') {
        filtered = serialized.filter((c) => c.phase === tab);
      } else if (tab === 'my') {
        filtered = serialized.filter((c) => c.is_joined);
      }

      return ok(res, filtered);
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.get(
  '/challenges/:slug',
  optionalAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const currentUserId = req.user?.id ?? null;
      const slug = String(req.params.slug || '').trim();
      const blockedIds = await getBlockedIdsFor(currentUserId);

      const challenge = await prisma.challenge.findUnique({
        where: { slug },
        include: {
          hobby: true,
          community: true,
          participants: {
            include: { user: { include: { profile: true } } },
            orderBy: { joinedAt: 'desc' },
          },
          submissions: {
            include: { user: { include: { profile: true } } },
            orderBy: { createdAt: 'desc' },
          },
          savedChallenges:
            currentUserId !== null
              ? { where: { userId: currentUserId }, select: { userId: true } }
              : false,
        },
      });

      if (!challenge) {
        return errorResponse(res, 'NOT_FOUND', 'Challenge not found.', 404);
      }

      const visibleParticipants = challenge.participants
        .filter(
          (p) =>
            p.user &&
            p.user.isActive &&
            !p.user.isSuspended &&
            !blockedIds.includes(p.userId) &&
            (p.userId === currentUserId || p.user.profile?.profileVisibility !== 'private'),
        )
        .slice(0, 24)
        .map((p) => ({
          ...serializeUserSummary(p.user),
          status: p.status,
        }));

      const followingIds = new Set(
        currentUserId
          ? (
              await prisma.follow.findMany({
                where: { followerId: currentUserId },
                select: { followingId: true },
              })
            ).map((f) => f.followingId)
          : [],
      );

      const visibleSubmissions = challenge.submissions
        .filter((s) => {
          if (!s.user || !s.user.isActive || s.user.isSuspended || blockedIds.includes(s.userId)) {
            return false;
          }
          if (s.userId === currentUserId) return true;
          const vis = s.user.profile?.profileVisibility ?? 'public';
          if (vis === 'private') return false;
          if (vis === 'followers' && !followingIds.has(s.userId)) return false;
          return true;
        })
        .map((s) => ({
          id: s.id,
          user: serializeUserSummary(s.user),
          notes: s.notes,
          media_url: signCoverUrlIfNeeded(s.mediaUrl),
          created_at: s.createdAt.toISOString(),
        }));

      return ok(res, {
        ...serializeChallenge(challenge, currentUserId),
        participants: visibleParticipants,
        submissions: visibleSubmissions,
      });
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.post(
  '/challenges',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = req.body ?? {};
      const communityId = body.community_id ? Number(body.community_id) : null;
      if (!(await isCommunityModOrAdmin(req.user!, communityId))) {
        return errorResponse(
          res,
          'FORBIDDEN',
          'Only moderators or admins can create challenges.',
          403,
        );
      }

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const hobbyId = body.hobby_id ? Number(body.hobby_id) : null;
      if (!title || !hobbyId || !Number.isInteger(hobbyId)) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Title and hobby_id are required.');
      }

      const startD = body.start_date ? new Date(String(body.start_date)) : new Date();
      const endD = body.end_date ? new Date(String(body.end_date)) : new Date();
      if (Number.isNaN(startD.getTime()) || Number.isNaN(endD.getTime())) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Invalid date format.');
      }

      const baseSlug = slugify(title).slice(0, 120);
      let slug = baseSlug;
      let idx = 2;
      while (await prisma.challenge.findUnique({ where: { slug } })) {
        slug = `${baseSlug.slice(0, 110)}-${idx}`;
        idx += 1;
      }

      const challenge = await prisma.challenge.create({
        data: {
          hobbyId,
          communityId,
          createdBy: req.user!.id,
          title: title.slice(0, 160),
          slug,
          description: String(body.description || '').trim(),
          coverUrl: body.cover_url || null,
          howItWorks: Array.isArray(body.how_it_works) ? body.how_it_works : [],
          startDate: startD,
          endDate: endD,
          isFeatured: req.user!.role === 'admin' && Boolean(body.is_featured),
        },
        include: {
          hobby: true,
          community: true,
          participants: { select: { userId: true } },
        },
      });

      return created(res, serializeChallenge(challenge, req.user!.id));
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.post(
  '/challenges/:slug/join',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const challenge = await prisma.challenge.findUnique({
        where: { slug: String(req.params.slug || '').trim() },
      });
      if (!challenge) {
        return errorResponse(res, 'NOT_FOUND', 'Challenge not found.', 404);
      }

      await prisma.challengeParticipant.upsert({
        where: {
          challengeId_userId: { challengeId: challenge.id, userId: req.user!.id },
        },
        create: { challengeId: challenge.id, userId: req.user!.id },
        update: {},
      });

      const refreshed = await prisma.challenge.findUniqueOrThrow({
        where: { id: challenge.id },
        include: {
          hobby: true,
          community: true,
          participants: { select: { userId: true } },
          savedChallenges: { where: { userId: req.user!.id }, select: { userId: true } },
        },
      });
      return ok(res, serializeChallenge(refreshed, req.user!.id));
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.delete(
  '/challenges/:slug/join',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const challenge = await prisma.challenge.findUnique({
        where: { slug: String(req.params.slug || '').trim() },
      });
      if (!challenge) {
        return errorResponse(res, 'NOT_FOUND', 'Challenge not found.', 404);
      }

      await prisma.challengeParticipant.deleteMany({
        where: { challengeId: challenge.id, userId: req.user!.id },
      });

      const refreshed = await prisma.challenge.findUniqueOrThrow({
        where: { id: challenge.id },
        include: {
          hobby: true,
          community: true,
          participants: { select: { userId: true } },
          savedChallenges: { where: { userId: req.user!.id }, select: { userId: true } },
        },
      });
      return ok(res, serializeChallenge(refreshed, req.user!.id));
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.post(
  '/challenges/:slug/submissions',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const challenge = await prisma.challenge.findUnique({
        where: { slug: String(req.params.slug || '').trim() },
      });
      if (!challenge) {
        return errorResponse(res, 'NOT_FOUND', 'Challenge not found.', 404);
      }

      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
      if (!notes) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Progress notes are required.');
      }

      const markCompleted = Boolean(req.body?.mark_completed);

      await prisma.challengeParticipant.upsert({
        where: {
          challengeId_userId: { challengeId: challenge.id, userId: req.user!.id },
        },
        create: {
          challengeId: challenge.id,
          userId: req.user!.id,
          status: markCompleted ? 'completed' : 'joined',
          completedAt: markCompleted ? new Date() : null,
        },
        update: markCompleted ? { status: 'completed', completedAt: new Date() } : {},
      });

      const sub = await prisma.challengeSubmission.create({
        data: {
          challengeId: challenge.id,
          userId: req.user!.id,
          notes,
          mediaUrl: normalizeStoredCloudinaryUrl(req.body?.media_url),
        },
      });

      return created(res, {
        id: sub.id,
        notes: sub.notes,
        media_url: signCoverUrlIfNeeded(sub.mediaUrl),
        created_at: sub.createdAt.toISOString(),
      });
    } catch (err) {
      return next(err);
    }
  },
);

// -------------------- RESOURCES --------------------

challengesResourcesRouter.get(
  '/resources',
  optionalAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const currentUserId = req.user?.id ?? null;
      const rtype = String(req.query.type || '').trim();
      const hobbySlug = String(req.query.hobby || '').trim();
      const communitySlug = String(req.query.community || '').trim();
      const q = String(req.query.q || '').trim();
      const blockedIds = await getBlockedIdsFor(currentUserId);

      let hobbyId: number | undefined;
      if (hobbySlug) {
        const h = await prisma.hobby.findUnique({ where: { slug: hobbySlug } });
        if (!h) return ok(res, []);
        hobbyId = h.id;
      }

      let communityId: number | undefined;
      if (communitySlug) {
        const c = await prisma.community.findUnique({ where: { slug: communitySlug } });
        if (!c) return ok(res, []);
        communityId = c.id;
      }

      const items = await prisma.resource.findMany({
        where: {
          ...(rtype && rtype !== 'all' ? { resourceType: rtype } : {}),
          ...(hobbyId !== undefined ? { hobbyId } : {}),
          ...(communityId !== undefined ? { communityId } : {}),
          ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
          ...(q
            ? {
                OR: [
                  { title: { contains: q, mode: 'insensitive' as const } },
                  { description: { contains: q, mode: 'insensitive' as const } },
                ],
              }
            : {}),
        },
        include: {
          hobby: true,
          community: true,
          author: { include: { profile: true } },
          savedResources:
            currentUserId !== null
              ? { where: { userId: currentUserId }, select: { userId: true } }
              : false,
        },
        orderBy: { createdAt: 'desc' },
      });

      return ok(
        res,
        items.map((r) => serializeResource(r, currentUserId)),
      );
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.get(
  '/resources/:resourceId',
  optionalAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const currentUserId = req.user?.id ?? null;
      const resourceId = Number(req.params.resourceId);
      const blockedIds = await getBlockedIdsFor(currentUserId);

      const resource = Number.isInteger(resourceId)
        ? await prisma.resource.findUnique({
            where: { id: resourceId },
            include: {
              hobby: true,
              community: true,
              author: { include: { profile: true } },
              savedResources:
                currentUserId !== null
                  ? { where: { userId: currentUserId }, select: { userId: true } }
                  : false,
            },
          })
        : null;

      if (!resource || (resource.authorId && blockedIds.includes(resource.authorId))) {
        return errorResponse(res, 'NOT_FOUND', 'Resource not found.', 404);
      }

      return ok(res, serializeResource(resource, currentUserId));
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.post(
  '/resources',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = req.body ?? {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const externalUrl = typeof body.external_url === 'string' ? body.external_url.trim() : '';
      const hobbyId = body.hobby_id ? Number(body.hobby_id) : null;
      const rawType = String(body.resource_type || 'article').trim();
      const resourceType = ['article', 'tutorial', 'book', 'video', 'guide'].includes(rawType)
        ? rawType
        : 'article';

      if (!title || !hobbyId || !Number.isInteger(hobbyId)) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Title and hobby_id are required.');
      }
      if (!isValidHttpUrl(externalUrl)) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Please provide a valid http(s) URL.');
      }

      const resource = await prisma.resource.create({
        data: {
          authorId: req.user!.id,
          hobbyId,
          communityId: body.community_id ? Number(body.community_id) : null,
          title: title.slice(0, 180),
          description: String(body.description || '').trim(),
          resourceType,
          externalUrl: externalUrl.slice(0, 512),
        },
        include: {
          hobby: true,
          community: true,
          author: { include: { profile: true } },
        },
      });

      return created(res, serializeResource(resource, req.user!.id));
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.put(
  '/resources/:resourceId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const resourceId = Number(req.params.resourceId);
      const resource = Number.isInteger(resourceId)
        ? await prisma.resource.findUnique({ where: { id: resourceId } })
        : null;
      if (!resource) {
        return errorResponse(res, 'NOT_FOUND', 'Resource not found.', 404);
      }
      if (resource.authorId !== req.user!.id && req.user!.role !== 'admin') {
        return errorResponse(res, 'FORBIDDEN', 'You cannot modify this resource.', 403);
      }

      const body = req.body ?? {};
      if ('external_url' in body && !isValidHttpUrl(String(body.external_url || '').trim())) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Please provide a valid http(s) URL.');
      }

      const updated = await prisma.resource.update({
        where: { id: resource.id },
        data: {
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 180) }
            : {}),
          ...('description' in body ? { description: String(body.description || '').trim() } : {}),
          ...(['article', 'tutorial', 'book', 'video', 'guide'].includes(body.resource_type)
            ? { resourceType: String(body.resource_type) }
            : {}),
          ...('external_url' in body
            ? { externalUrl: String(body.external_url).trim().slice(0, 512) }
            : {}),
        },
        include: {
          hobby: true,
          community: true,
          author: { include: { profile: true } },
          savedResources: { where: { userId: req.user!.id }, select: { userId: true } },
        },
      });

      return ok(res, serializeResource(updated, req.user!.id));
    } catch (err) {
      return next(err);
    }
  },
);

challengesResourcesRouter.delete(
  '/resources/:resourceId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const resourceId = Number(req.params.resourceId);
      const resource = Number.isInteger(resourceId)
        ? await prisma.resource.findUnique({ where: { id: resourceId } })
        : null;
      if (!resource) {
        return errorResponse(res, 'NOT_FOUND', 'Resource not found.', 404);
      }
      if (resource.authorId !== req.user!.id && req.user!.role !== 'admin') {
        return errorResponse(res, 'FORBIDDEN', 'You cannot delete this resource.', 403);
      }

      await prisma.resource.delete({ where: { id: resource.id } });
      return ok(res, { deleted: true });
    } catch (err) {
      return next(err);
    }
  },
);
