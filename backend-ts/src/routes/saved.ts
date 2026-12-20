import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { errorResponse, ok } from '../utils/responses.js';
import {
  serializeChallenge,
  serializePost,
  serializeRecord,
  serializeResource,
} from '../utils/serializers.js';
import { canViewPost, POST_INCLUDE } from './posts.js';
import { canViewRecord, RECORD_INCLUDE } from './spaces.js';

export const savedRouter = Router();

async function getBlockedIdsFor(userId: number): Promise<number[]> {
  const rows = await prisma.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

savedRouter.get('/saved', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const tab = String(req.query.tab || 'records').trim();
    const blockedIds = await getBlockedIdsFor(userId);

    if (tab === 'records') {
      const rows = await prisma.savedRecord.findMany({
        where: { userId },
        include: { record: { include: RECORD_INCLUDE } },
        orderBy: { createdAt: 'desc' },
      });

      const visible = [];
      for (const row of rows) {
        const rec = row.record;
        if (
          rec &&
          !blockedIds.includes(rec.userId) &&
          (await canViewRecord(rec, userId))
        ) {
          visible.push({
            ...serializeRecord(rec, userId),
            saved_by_me: true,
          });
        }
      }
      return ok(res, visible);
    }

    if (tab === 'resources') {
      const rows = await prisma.savedResource.findMany({
        where: { userId },
        include: {
          resource: {
            include: {
              hobby: true,
              community: true,
              author: { include: { profile: true } },
              savedResources: { where: { userId }, select: { userId: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return ok(
        res,
        rows
          .filter((r) => r.resource && (!r.resource.authorId || !blockedIds.includes(r.resource.authorId)))
          .map((r) => serializeResource(r.resource, userId)),
      );
    }

    if (tab === 'challenges') {
      const rows = await prisma.savedChallenge.findMany({
        where: { userId },
        include: {
          challenge: {
            include: {
              hobby: true,
              community: true,
              participants: { select: { userId: true } },
              savedChallenges: { where: { userId }, select: { userId: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return ok(
        res,
        rows
          .filter((r) => r.challenge)
          .map((r) => serializeChallenge(r.challenge, userId)),
      );
    }

    // Default / posts tab
    const rows = await prisma.savedPost.findMany({
      where: { userId },
      include: { post: { include: POST_INCLUDE } },
      orderBy: { createdAt: 'desc' },
    });

    const visiblePosts = [];
    for (const row of rows) {
      const p = row.post;
      if (p && !blockedIds.includes(p.authorId) && (await canViewPost(p, userId))) {
        visiblePosts.push(serializePost(p, userId));
      }
    }
    return ok(res, visiblePosts);
  } catch (err) {
    return next(err);
  }
});

savedRouter.post('/saved/records/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({
          where: { id: recordId },
          include: { hobbySpace: { select: { userId: true, visibility: true } } },
        })
      : null;

    const blockedIds = await getBlockedIdsFor(req.user!.id);
    if (
      !record ||
      blockedIds.includes(record.userId) ||
      !(await canViewRecord(record, req.user!.id))
    ) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }

    await prisma.savedRecord.upsert({
      where: { userId_recordId: { userId: req.user!.id, recordId: record.id } },
      create: { userId: req.user!.id, recordId: record.id },
      update: {},
    });
    return ok(res, { saved: true });
  } catch (err) {
    return next(err);
  }
});

savedRouter.delete('/saved/records/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    if (Number.isInteger(recordId)) {
      await prisma.savedRecord.deleteMany({
        where: { userId: req.user!.id, recordId },
      });
    }
    return ok(res, { saved: false });
  } catch (err) {
    return next(err);
  }
});

savedRouter.post('/saved/posts/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.id);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;
    if (!post || !(await canViewPost(post, req.user!.id))) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }

    await prisma.savedPost.upsert({
      where: { userId_postId: { userId: req.user!.id, postId: post.id } },
      create: { userId: req.user!.id, postId: post.id },
      update: {},
    });
    return ok(res, { saved: true });
  } catch (err) {
    return next(err);
  }
});

savedRouter.delete('/saved/posts/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.id);
    if (Number.isInteger(postId)) {
      await prisma.savedPost.deleteMany({
        where: { userId: req.user!.id, postId },
      });
    }
    return ok(res, { saved: false });
  } catch (err) {
    return next(err);
  }
});

savedRouter.post('/saved/resources/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const resourceId = Number(req.params.id);
    const resource = Number.isInteger(resourceId)
      ? await prisma.resource.findUnique({ where: { id: resourceId } })
      : null;
    if (!resource) {
      return errorResponse(res, 'NOT_FOUND', 'Resource not found.', 404);
    }

    await prisma.savedResource.upsert({
      where: { userId_resourceId: { userId: req.user!.id, resourceId: resource.id } },
      create: { userId: req.user!.id, resourceId: resource.id },
      update: {},
    });
    return ok(res, { saved: true });
  } catch (err) {
    return next(err);
  }
});

savedRouter.delete('/saved/resources/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const resourceId = Number(req.params.id);
    if (Number.isInteger(resourceId)) {
      await prisma.savedResource.deleteMany({
        where: { userId: req.user!.id, resourceId },
      });
    }
    return ok(res, { saved: false });
  } catch (err) {
    return next(err);
  }
});

savedRouter.post('/saved/challenges/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const challengeId = Number(req.params.id);
    const challenge = Number.isInteger(challengeId)
      ? await prisma.challenge.findUnique({ where: { id: challengeId } })
      : null;
    if (!challenge) {
      return errorResponse(res, 'NOT_FOUND', 'Challenge not found.', 404);
    }

    await prisma.savedChallenge.upsert({
      where: { userId_challengeId: { userId: req.user!.id, challengeId: challenge.id } },
      create: { userId: req.user!.id, challengeId: challenge.id },
      update: {},
    });
    return ok(res, { saved: true });
  } catch (err) {
    return next(err);
  }
});

savedRouter.delete('/saved/challenges/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const challengeId = Number(req.params.id);
    if (Number.isInteger(challengeId)) {
      await prisma.savedChallenge.deleteMany({
        where: { userId: req.user!.id, challengeId },
      });
    }
    return ok(res, { saved: false });
  } catch (err) {
    return next(err);
  }
});
