import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth.js';
import { normalizeStoredCloudinaryUrl } from '../services/storage.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { serializeJourney } from '../utils/serializers.js';

export const journeysRouter = Router();

const JOURNEY_INCLUDE = {
  user: { include: { profile: true } },
  hobby: true,
  goals: { orderBy: { sortOrder: 'asc' as const } },
  milestones: { orderBy: { sortOrder: 'asc' as const } },
  notes: { orderBy: { createdAt: 'desc' as const } },
};

function parseOptionalDate(val: unknown): Date | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  const d = new Date(val.trim());
  return Number.isNaN(d.getTime()) ? null : d;
}

async function isBlockedBetween(userA: number | null, userB: number): Promise<boolean> {
  if (userA === null || userA === userB) return false;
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

async function recomputeJourneyStatus(journeyId: number, currentStatus: string) {
  const milestones = await prisma.milestone.findMany({
    where: { journeyId },
    select: { isCompleted: true },
  });
  if (milestones.length > 0 && milestones.every((m) => m.isCompleted)) {
    await prisma.learningJourney.update({
      where: { id: journeyId },
      data: { status: 'completed', completedAt: new Date() },
    });
  } else if (currentStatus === 'completed') {
    await prisma.learningJourney.update({
      where: { id: journeyId },
      data: { status: 'active', completedAt: null },
    });
  }
}

journeysRouter.get('/', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const username = String(req.query.username || '').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim();
    const hobbyId = req.query.hobby_id ? Number(req.query.hobby_id) : null;
    const spaceId = req.query.space_id ? Number(req.query.space_id) : null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};

    if (spaceId && Number.isInteger(spaceId)) {
      const space = await prisma.hobbySpace.findUnique({ where: { id: spaceId } });
      if (!space) {
        return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
      }
      if (space.visibility === 'private' && currentUserId !== space.userId) {
        return errorResponse(res, 'FORBIDDEN', 'This hobby space is private.', 403);
      }
      if (space.visibility === 'followers' && currentUserId !== space.userId) {
        const follow = currentUserId
          ? await prisma.follow.findUnique({
              where: { followerId_followingId: { followerId: currentUserId, followingId: space.userId } },
            })
          : null;
        if (!follow) {
          return errorResponse(res, 'FORBIDDEN', 'This hobby space is private.', 403);
        }
      }
      where.hobbySpaceId = spaceId;
      where.userId = space.userId;
      if (currentUserId !== space.userId) {
        where.visibility = 'public';
      }
    } else if (username) {
      const target = await prisma.user.findFirst({
        where: { username, isActive: true, isSuspended: false },
      });
      if (!target) {
        return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
      }
      if (await isBlockedBetween(currentUserId, target.id)) {
        return ok(res, []);
      }
      where.userId = target.id;
      if (currentUserId !== target.id) {
        where.visibility = 'public';
      }
    } else if (currentUserId !== null) {
      where.userId = currentUserId;
    } else {
      where.visibility = 'public';
    }

    if (['active', 'completed', 'paused'].includes(status)) {
      where.status = status;
    }
    if (hobbyId && Number.isInteger(hobbyId)) {
      where.hobbyId = hobbyId;
    }

    const journeys = await prisma.learningJourney.findMany({
      where,
      include: JOURNEY_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });

    return ok(
      res,
      journeys.map((j) => serializeJourney(j, true)),
    );
  } catch (err) {
    return next(err);
  }
});

journeysRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Journey title is required.');
    }

    const hobbySpaceId = body.hobby_space_id ? Number(body.hobby_space_id) : null;
    if (hobbySpaceId !== null) {
      const space = await prisma.hobbySpace.findUnique({ where: { id: hobbySpaceId } });
      if (!space || space.userId !== req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'Invalid hobby space.', 403);
      }
    }

    const visibility = body.visibility === 'private' ? 'private' : 'public';
    const goalsInput: string[] = Array.isArray(body.goals)
      ? body.goals.map((g: unknown) => String(g).trim()).filter(Boolean)
      : [];
    const milestonesInput: { title: string; description: string }[] = Array.isArray(
      body.milestones,
    )
      ? body.milestones
          .map((m: unknown) => {
            if (typeof m === 'object' && m !== null) {
              const obj = m as { title?: unknown; description?: unknown };
              return {
                title: String(obj.title || '').trim(),
                description: String(obj.description || '').trim(),
              };
            }
            return { title: String(m || '').trim(), description: '' };
          })
          .filter((m: { title: string }) => Boolean(m.title))
      : [];

    const journey = await prisma.learningJourney.create({
      data: {
        userId: req.user!.id,
        hobbySpaceId,
        hobbyId: body.hobby_id ? Number(body.hobby_id) : null,
        title: title.slice(0, 180),
        description: String(body.description || '').trim(),
        visibility,
        startDate: parseOptionalDate(body.start_date) ?? new Date(),
        targetDate: parseOptionalDate(body.target_date),
        goals: {
          create: goalsInput.map((gTitle, idx) => ({
            title: gTitle.slice(0, 200),
            sortOrder: idx,
          })),
        },
        milestones: {
          create: milestonesInput.map((m, idx) => ({
            title: m.title.slice(0, 200),
            description: m.description,
            sortOrder: idx,
          })),
        },
      },
      include: JOURNEY_INCLUDE,
    });

    return created(res, serializeJourney(journey, true));
  } catch (err) {
    return next(err);
  }
});

journeysRouter.get('/:journeyId', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const journeyId = Number(req.params.journeyId);
    const journey = Number.isInteger(journeyId)
      ? await prisma.learningJourney.findUnique({
          where: { id: journeyId },
          include: JOURNEY_INCLUDE,
        })
      : null;

    if (!journey) {
      return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
    }
    const currentUserId = req.user?.id ?? null;
    const profileVisibility = journey.user?.profile?.profileVisibility ?? 'public';
    if (currentUserId !== journey.userId) {
      if (
        journey.visibility === 'private' ||
        profileVisibility === 'private' ||
        (await isBlockedBetween(currentUserId, journey.userId))
      ) {
        return errorResponse(res, 'FORBIDDEN', 'This learning journey is private.', 403);
      }
      if (journey.visibility === 'followers' || profileVisibility === 'followers') {
        if (!currentUserId) {
          return errorResponse(res, 'FORBIDDEN', 'This learning journey is private.', 403);
        }
        const follow = await prisma.follow.findUnique({
          where: {
            followerId_followingId: { followerId: currentUserId, followingId: journey.userId },
          },
        });
        if (!follow) {
          return errorResponse(res, 'FORBIDDEN', 'This learning journey is private.', 403);
        }
      }
    }

    return ok(res, serializeJourney(journey, true));
  } catch (err) {
    return next(err);
  }
});

journeysRouter.put('/:journeyId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const journeyId = Number(req.params.journeyId);
    const journey = Number.isInteger(journeyId)
      ? await prisma.learningJourney.findUnique({ where: { id: journeyId } })
      : null;
    if (!journey) {
      return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
    }
    if (journey.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot modify this journey.', 403);
    }

    const body = req.body ?? {};
    const updated = await prisma.learningJourney.update({
      where: { id: journey.id },
      data: {
        ...(typeof body.title === 'string' && body.title.trim()
          ? { title: body.title.trim().slice(0, 180) }
          : {}),
        ...('description' in body ? { description: String(body.description || '').trim() } : {}),
        ...(['public', 'private'].includes(body.visibility)
          ? { visibility: String(body.visibility) }
          : {}),
        ...(['active', 'completed', 'paused'].includes(body.status)
          ? { status: String(body.status) }
          : {}),
        ...('target_date' in body ? { targetDate: parseOptionalDate(body.target_date) } : {}),
      },
      include: JOURNEY_INCLUDE,
    });

    return ok(res, serializeJourney(updated, true));
  } catch (err) {
    return next(err);
  }
});

journeysRouter.delete('/:journeyId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const journeyId = Number(req.params.journeyId);
    const journey = Number.isInteger(journeyId)
      ? await prisma.learningJourney.findUnique({ where: { id: journeyId } })
      : null;
    if (!journey) {
      return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
    }
    if (journey.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this journey.', 403);
    }

    await prisma.learningJourney.delete({ where: { id: journey.id } });
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

journeysRouter.post(
  '/:journeyId/milestones',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const journeyId = Number(req.params.journeyId);
      const journey = Number.isInteger(journeyId)
        ? await prisma.learningJourney.findUnique({
            where: { id: journeyId },
            include: { _count: { select: { milestones: true } } },
          })
        : null;
      if (!journey) {
        return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
      }
      if (journey.userId !== req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'You cannot modify this journey.', 403);
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!title) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Milestone title is required.');
      }

      await prisma.milestone.create({
        data: {
          journeyId: journey.id,
          title: title.slice(0, 200),
          description: String(req.body?.description || '').trim(),
          evidenceUrl: normalizeStoredCloudinaryUrl(req.body?.evidence_url),
          sortOrder: journey._count.milestones,
        },
      });
      await recomputeJourneyStatus(journey.id, journey.status);

      const refreshed = await prisma.learningJourney.findUniqueOrThrow({
        where: { id: journey.id },
        include: JOURNEY_INCLUDE,
      });
      return created(res, serializeJourney(refreshed, true));
    } catch (err) {
      return next(err);
    }
  },
);

journeysRouter.put(
  '/:journeyId/milestones/:milestoneId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const journeyId = Number(req.params.journeyId);
      const milestoneId = Number(req.params.milestoneId);
      const journey = Number.isInteger(journeyId)
        ? await prisma.learningJourney.findUnique({ where: { id: journeyId } })
        : null;
      if (!journey) {
        return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
      }
      if (journey.userId !== req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'You cannot modify this journey.', 403);
      }

      const milestone = Number.isInteger(milestoneId)
        ? await prisma.milestone.findFirst({ where: { id: milestoneId, journeyId: journey.id } })
        : null;
      if (!milestone) {
        return errorResponse(res, 'NOT_FOUND', 'Milestone not found.', 404);
      }

      const body = req.body ?? {};
      const isCompleted =
        'is_completed' in body ? Boolean(body.is_completed) : milestone.isCompleted;

      await prisma.milestone.update({
        where: { id: milestone.id },
        data: {
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 200) }
            : {}),
          ...('description' in body ? { description: String(body.description || '').trim() } : {}),
          ...('evidence_url' in body ? { evidenceUrl: normalizeStoredCloudinaryUrl(body.evidence_url) } : {}),
          ...('is_completed' in body
            ? { isCompleted, completedAt: isCompleted ? new Date() : null }
            : {}),
        },
      });
      await recomputeJourneyStatus(journey.id, journey.status);

      const refreshed = await prisma.learningJourney.findUniqueOrThrow({
        where: { id: journey.id },
        include: JOURNEY_INCLUDE,
      });
      return ok(res, serializeJourney(refreshed, true));
    } catch (err) {
      return next(err);
    }
  },
);

journeysRouter.delete(
  '/:journeyId/milestones/:milestoneId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const journeyId = Number(req.params.journeyId);
      const milestoneId = Number(req.params.milestoneId);
      const journey = Number.isInteger(journeyId)
        ? await prisma.learningJourney.findUnique({ where: { id: journeyId } })
        : null;
      if (!journey) {
        return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
      }
      if (journey.userId !== req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'You cannot modify this journey.', 403);
      }

      const milestone = Number.isInteger(milestoneId)
        ? await prisma.milestone.findFirst({ where: { id: milestoneId, journeyId: journey.id } })
        : null;
      if (!milestone) {
        return errorResponse(res, 'NOT_FOUND', 'Milestone not found.', 404);
      }

      await prisma.milestone.delete({ where: { id: milestone.id } });
      await recomputeJourneyStatus(journey.id, journey.status);

      const refreshed = await prisma.learningJourney.findUniqueOrThrow({
        where: { id: journey.id },
        include: JOURNEY_INCLUDE,
      });
      return ok(res, serializeJourney(refreshed, true));
    } catch (err) {
      return next(err);
    }
  },
);

journeysRouter.post(
  '/:journeyId/notes',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const journeyId = Number(req.params.journeyId);
      const journey = Number.isInteger(journeyId)
        ? await prisma.learningJourney.findUnique({ where: { id: journeyId } })
        : null;
      if (!journey) {
        return errorResponse(res, 'NOT_FOUND', 'Learning journey not found.', 404);
      }
      if (journey.userId !== req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'You cannot modify this journey.', 403);
      }

      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      if (!content) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Note content cannot be empty.');
      }

      let milestoneId: number | null = null;
      if (req.body?.milestone_id) {
        const mId = Number(req.body.milestone_id);
        const m = Number.isInteger(mId)
          ? await prisma.milestone.findFirst({ where: { id: mId, journeyId: journey.id } })
          : null;
        if (!m) {
          return errorResponse(res, 'NOT_FOUND', 'Milestone not found.', 404);
        }
        milestoneId = m.id;
      }

      await prisma.learningNote.create({
        data: {
          journeyId: journey.id,
          milestoneId,
          content,
          imageUrl: normalizeStoredCloudinaryUrl(req.body?.image_url),
        },
      });

      const refreshed = await prisma.learningJourney.findUniqueOrThrow({
        where: { id: journey.id },
        include: JOURNEY_INCLUDE,
      });
      return created(res, serializeJourney(refreshed, true));
    } catch (err) {
      return next(err);
    }
  },
);
