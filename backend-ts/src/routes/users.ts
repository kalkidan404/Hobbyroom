import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth.js';
import { normalizeStoredCloudinaryUrl } from '../services/storage.js';
import { errorResponse, ok } from '../utils/responses.js';
import {
  serializeCommunity,
  serializeHobby,
  serializeJourney,
  serializeSpace,
  serializeUserSummary,
} from '../utils/serializers.js';

export const usersRouter = Router();

async function getBlockedIdsFor(userId?: number): Promise<number[]> {
  if (!userId) return [];
  const rows = await prisma.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

usersRouter.get('/', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const current = req.user;
    const q = String(req.query.q || '').trim();
    const hobbySlug = String(req.query.hobby || '').trim();
    const tab = String(req.query.tab || 'suggested').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 12)), 50);

    const blockedIds = await getBlockedIdsFor(current?.id);
    const excludeIds = new Set<number>(blockedIds);
    if (current) excludeIds.add(current.id);

    let hobbyFilterId: number | undefined;
    if (hobbySlug) {
      const h = await prisma.hobby.findUnique({ where: { slug: hobbySlug } });
      if (h) hobbyFilterId = h.id;
    }

    const where = {
      isActive: true,
      isSuspended: false,
      NOT: { profile: { is: { profileVisibility: 'private' } } },
      ...(excludeIds.size > 0 ? { id: { notIn: Array.from(excludeIds) } } : {}),
      ...(q
        ? {
            OR: [
              { username: { contains: q, mode: 'insensitive' as const } },
              { profile: { is: { fullName: { contains: q, mode: 'insensitive' as const } } } },
              { profile: { is: { bio: { contains: q, mode: 'insensitive' as const } } } },
            ],
          }
        : {}),
      ...(hobbyFilterId
        ? { userHobbies: { some: { hobbyId: hobbyFilterId } } }
        : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: {
          profile: true,
          userHobbies: { include: { hobby: true } },
          _count: { select: { followers: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const currentHobbyIds = new Set<number>();
    const followingIds = new Set<number>();
    if (current) {
      const [myHobbies, myFollows] = await Promise.all([
        prisma.userHobby.findMany({ where: { userId: current.id }, select: { hobbyId: true } }),
        prisma.follow.findMany({ where: { followerId: current.id }, select: { followingId: true } }),
      ]);
      myHobbies.forEach((h) => currentHobbyIds.add(h.hobbyId));
      myFollows.forEach((f) => followingIds.add(f.followingId));
    }

    const results = users.map((u) => {
      const hobbies = u.userHobbies.map((uh) => ({
        id: uh.hobby.id,
        name: uh.hobby.name,
        slug: uh.hobby.slug,
      }));
      const sharedCount = hobbies.filter((h) => currentHobbyIds.has(h.id)).length;
      return {
        ...serializeUserSummary(u),
        hobbies,
        shared_hobbies_count: sharedCount,
        is_following: followingIds.has(u.id),
        follower_count: u._count.followers,
      };
    });

    if (tab === 'suggested' && currentHobbyIds.size > 0) {
      results.sort((a, b) => b.shared_hobbies_count - a.shared_hobbies_count);
    }

    const pages = Math.ceil(total / perPage);
    return ok(res, results, 200, {
      page,
      per_page: perPage,
      total,
      pages,
      has_next: page < pages,
    });
  } catch (err) {
    return next(err);
  }
});

usersRouter.put('/me/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body ?? {};

    const existing = await prisma.userProfile.findUnique({ where: { userId } });
    const fullName =
      typeof body.full_name === 'string' && body.full_name.trim().length >= 2
        ? body.full_name.trim()
        : existing?.fullName ?? req.user!.username;

    await prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        fullName,
        bio: typeof body.bio === 'string' ? body.bio.trim() : '',
        location: typeof body.location === 'string' ? body.location.trim() : '',
        avatarUrl: normalizeStoredCloudinaryUrl(body.avatar_url),
        coverUrl: normalizeStoredCloudinaryUrl(body.cover_url),
        profileVisibility: ['public', 'followers', 'private'].includes(body.profile_visibility)
          ? body.profile_visibility
          : 'public',
      },
      update: {
        fullName,
        ...(typeof body.bio === 'string' ? { bio: body.bio.trim() } : {}),
        ...(typeof body.location === 'string' ? { location: body.location.trim() } : {}),
        ...('avatar_url' in body ? { avatarUrl: normalizeStoredCloudinaryUrl(body.avatar_url) } : {}),
        ...('cover_url' in body ? { coverUrl: normalizeStoredCloudinaryUrl(body.cover_url) } : {}),
        ...(['public', 'followers', 'private'].includes(body.profile_visibility)
          ? { profileVisibility: body.profile_visibility }
          : {}),
      },
    });

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true },
    });
    return ok(res, serializeUserSummary(updated));
  } catch (err) {
    return next(err);
  }
});

usersRouter.put('/me/hobbies', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const hobbyIds: number[] = Array.isArray(req.body?.hobby_ids) ? req.body.hobby_ids : [];

    await prisma.userHobby.deleteMany({ where: { userId } });
    if (hobbyIds.length > 0) {
      const validHobbies = await prisma.hobby.findMany({
        where: { id: { in: hobbyIds } },
        select: { id: true },
      });
      if (validHobbies.length > 0) {
        await prisma.userHobby.createMany({
          data: validHobbies.map((h) => ({ userId, hobbyId: h.id })),
          skipDuplicates: true,
        });
      }
    }

    const updatedHobbies = await prisma.userHobby.findMany({
      where: { userId },
      include: {
        hobby: {
          include: {
            category: true,
            _count: { select: { communities: true, userHobbies: true } },
          },
        },
      },
    });
    return ok(res, updatedHobbies.map((uh) => serializeHobby(uh.hobby)));
  } catch (err) {
    return next(err);
  }
});

usersRouter.get('/me/blocked', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const rows = await prisma.blockedUser.findMany({
      where: { blockerId: req.user!.id },
      include: { blocked: { include: { profile: true } } },
    });
    return ok(res, rows.map((r) => serializeUserSummary(r.blocked)));
  } catch (err) {
    return next(err);
  }
});

usersRouter.get('/:username', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const current = req.user;
    const username = String(req.params.username || '').toLowerCase();
    const target = await prisma.user.findFirst({
      where: { username, isActive: true },
      include: { profile: true },
    });

    if (!target || target.isSuspended) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }

    const blockedIds = await getBlockedIdsFor(current?.id);
    if (current && blockedIds.includes(target.id)) {
      return errorResponse(res, 'FORBIDDEN', 'Profile is unavailable.', 403);
    }

    const visibility = target.profile?.profileVisibility ?? 'public';
    const isOwn = current !== undefined && current.id === target.id;
    const isFollowing = current
      ? (await prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: current.id, followingId: target.id } },
        })) !== null
      : false;

    if (visibility === 'private' && !isOwn) {
      return errorResponse(res, 'FORBIDDEN', 'This profile is private.', 403);
    }
    if (visibility === 'followers' && !(isOwn || isFollowing)) {
      return errorResponse(res, 'FORBIDDEN', 'Only followers can view this profile.', 403);
    }

    const allowedVisibilities = isOwn
      ? ['private', 'followers', 'public']
      : isFollowing
        ? ['public', 'followers']
        : ['public'];

    const [
      followerCount,
      followingCount,
      postCount,
      journeys,
      memberships,
      spaces,
      userHobbies,
    ] = await Promise.all([
      prisma.follow.count({ where: { followingId: target.id } }),
      prisma.follow.count({ where: { followerId: target.id } }),
      prisma.post.count({
        where: {
          authorId: target.id,
          isRemoved: false,
          ...(isOwn ? {} : { visibility: { in: allowedVisibilities } }),
        },
      }),
      prisma.learningJourney.findMany({
        where: { userId: target.id, ...(isOwn ? {} : { visibility: 'public' }) },
        include: { user: { include: { profile: true } }, hobby: true, milestones: true },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.communityMember.findMany({
        where: { userId: target.id },
        include: {
          community: {
            include: {
              hobby: { include: { category: true } },
              members: { select: { userId: true } },
            },
          },
        },
      }),
      prisma.hobbySpace.findMany({
        where: { userId: target.id, visibility: { in: allowedVisibilities } },
        include: {
          owner: { include: { profile: true } },
          records: { select: { visibility: true, isRemoved: true } },
          projects: { select: { visibility: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.userHobby.findMany({
        where: { userId: target.id },
        include: {
          hobby: {
            include: {
              category: true,
              _count: { select: { communities: true, userHobbies: true } },
            },
          },
        },
      }),
    ]);

    return ok(res, {
      ...serializeUserSummary(target),
      is_own: isOwn,
      is_following: isFollowing,
      follower_count: followerCount,
      following_count: followingCount,
      post_count: postCount,
      hobbies: userHobbies.map((uh) => serializeHobby(uh.hobby)),
      communities: memberships.map((m) => serializeCommunity(m.community, current?.id ?? null)),
      spaces: spaces.map((s) => serializeSpace(s, current?.id ?? null)),
      journeys: journeys.map((j) => serializeJourney(j)),
    });
  } catch (err) {
    return next(err);
  }
});

usersRouter.get('/:username/activity', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const current = req.user;
    const username = String(req.params.username || '').toLowerCase();
    const target = await prisma.user.findFirst({
      where: { username, isActive: true },
      include: { profile: true },
    });

    if (!target || target.isSuspended) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }

    const blockedIds = await getBlockedIdsFor(current?.id);
    if (current && blockedIds.includes(target.id)) {
      return errorResponse(res, 'FORBIDDEN', 'Profile is unavailable.', 403);
    }

    const visibility = target.profile?.profileVisibility ?? 'public';
    const isOwn = current !== undefined && current.id === target.id;
    const isFollowing = current
      ? (await prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: current.id, followingId: target.id } },
        })) !== null
      : false;

    if (visibility === 'private' && !isOwn) {
      return errorResponse(res, 'FORBIDDEN', 'This profile is private.', 403);
    }
    if (visibility === 'followers' && !(isOwn || isFollowing)) {
      return errorResponse(res, 'FORBIDDEN', 'Only followers can view this profile.', 403);
    }

    const allowedVisibilities = isOwn
      ? ['private', 'followers', 'public']
      : isFollowing
        ? ['public', 'followers']
        : ['public'];

    const currentYear = new Date().getUTCFullYear();
    const rawYear = Number(req.query.year || currentYear);
    const year = Number.isInteger(rawYear) && rawYear >= 1970 && rawYear <= 2100 ? rawYear : currentYear;
    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year, 11, 31));

    const recordWhere = {
      userId: target.id,
      isRemoved: false,
      visibility: { in: allowedVisibilities },
      hobbySpace: { is: { visibility: { in: allowedVisibilities } } },
      AND: [
        {
          OR: [
            { projectId: null },
            { project: { is: { visibility: { in: allowedVisibilities } } } },
          ],
        },
      ],
    };

    const [spaces, projectGroups, recordAgg, allDates, yearSpaceGroups] = await Promise.all([
      prisma.hobbySpace.findMany({
        where: { userId: target.id, visibility: { in: allowedVisibilities } },
        select: { id: true, name: true },
      }),
      prisma.project.groupBy({
        by: ['status'],
        where: {
          userId: target.id,
          visibility: { in: allowedVisibilities },
          hobbySpace: { is: { visibility: { in: allowedVisibilities } } },
        },
        _count: { id: true },
      }),
      prisma.hobbyRecord.aggregate({
        where: recordWhere,
        _count: { id: true },
        _min: { activityDate: true },
        _max: { activityDate: true },
      }),
      prisma.hobbyRecord.groupBy({
        by: ['activityDate'],
        where: recordWhere,
        _count: { id: true },
      }),
      prisma.hobbyRecord.groupBy({
        by: ['activityDate', 'hobbySpaceId'],
        where: {
          ...recordWhere,
          activityDate: { gte: start, lte: end },
        },
        _count: { id: true },
      }),
    ]);

    const spaceNameById = new Map(spaces.map((s) => [s.id, s.name]));
    const dayMap = new Map<string, { count: number; spaces: Map<number, number> }>();

    for (const row of yearSpaceGroups) {
      const dateKey = row.activityDate.toISOString().slice(0, 10);
      let entry = dayMap.get(dateKey);
      if (!entry) {
        entry = { count: 0, spaces: new Map() };
        dayMap.set(dateKey, entry);
      }
      entry.count += row._count.id;
      entry.spaces.set(
        row.hobbySpaceId,
        (entry.spaces.get(row.hobbySpaceId) ?? 0) + row._count.id,
      );
    }

    const days = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, entry]) => ({
        date,
        count: entry.count,
        spaces: Array.from(entry.spaces.entries()).map(([spaceId, count]) => ({
          space_id: spaceId,
          space_name: spaceNameById.get(spaceId) ?? 'Hobby Space',
          count,
        })),
      }));

    const yearsSet = new Set<number>([currentYear, year]);
    for (const row of allDates) {
      yearsSet.add(row.activityDate.getUTCFullYear());
    }
    const availableYears = Array.from(yearsSet).sort((a, b) => b - a);
    const totalProjects = projectGroups.reduce((acc, g) => acc + g._count.id, 0);
    const completedProjects =
      projectGroups.find((g) => g.status === 'completed')?._count.id ?? 0;

    return ok(res, {
      year,
      available_years: availableYears,
      total_spaces: spaces.length,
      total_records: recordAgg._count.id,
      total_projects: totalProjects,
      completed_projects: completedProjects,
      first_activity_date: recordAgg._min.activityDate
        ? recordAgg._min.activityDate.toISOString().slice(0, 10)
        : null,
      last_activity_date: recordAgg._max.activityDate
        ? recordAgg._max.activityDate.toISOString().slice(0, 10)
        : null,
      total_records_in_year: days.reduce((acc, d) => acc + d.count, 0),
      active_days_in_year: days.length,
      days,
    });
  } catch (err) {
    return next(err);
  }
});

usersRouter.post('/:username/follow', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const current = req.user!;
    const target = await prisma.user.findFirst({
      where: { username: String(req.params.username).toLowerCase(), isActive: true },
    });
    if (!target || target.isSuspended) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }
    if (target.id === current.id) {
      return errorResponse(res, 'VALIDATION_ERROR', 'You cannot follow yourself.');
    }
    const blockedIds = await getBlockedIdsFor(current.id);
    if (blockedIds.includes(target.id)) {
      return errorResponse(res, 'FORBIDDEN', 'Cannot follow this user.', 403);
    }

    const existing = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: current.id, followingId: target.id } },
    });
    if (!existing) {
      await prisma.follow.create({
        data: { followerId: current.id, followingId: target.id },
      });
      const profile = await prisma.userProfile.findUnique({ where: { userId: current.id } });
      await prisma.notification.create({
        data: {
          recipientId: target.id,
          actorId: current.id,
          notificationType: 'follow',
          entityType: 'user',
          entityId: current.id,
          summary: `${profile?.fullName ?? current.username} started following you.`,
        },
      });
    }
    return ok(res, { is_following: true });
  } catch (err) {
    return next(err);
  }
});

usersRouter.delete('/:username/follow', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const target = await prisma.user.findUnique({
      where: { username: String(req.params.username).toLowerCase() },
    });
    if (!target) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }
    await prisma.follow.deleteMany({
      where: { followerId: req.user!.id, followingId: target.id },
    });
    return ok(res, { is_following: false });
  } catch (err) {
    return next(err);
  }
});

usersRouter.post('/:username/block', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const current = req.user!;
    const target = await prisma.user.findUnique({
      where: { username: String(req.params.username).toLowerCase() },
    });
    if (!target) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }
    if (target.id === current.id) {
      return errorResponse(res, 'VALIDATION_ERROR', 'You cannot block yourself.');
    }

    await prisma.blockedUser.upsert({
      where: { blockerId_blockedId: { blockerId: current.id, blockedId: target.id } },
      create: { blockerId: current.id, blockedId: target.id },
      update: {},
    });
    await prisma.follow.deleteMany({
      where: {
        OR: [
          { followerId: current.id, followingId: target.id },
          { followerId: target.id, followingId: current.id },
        ],
      },
    });
    return ok(res, { blocked: true });
  } catch (err) {
    return next(err);
  }
});

usersRouter.delete('/:username/block', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const target = await prisma.user.findUnique({
      where: { username: String(req.params.username).toLowerCase() },
    });
    if (!target) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }
    await prisma.blockedUser.deleteMany({
      where: { blockerId: req.user!.id, blockedId: target.id },
    });
    return ok(res, { blocked: false });
  } catch (err) {
    return next(err);
  }
});

async function canViewFollowList(
  target: { id: number; profile: { profileVisibility: string } | null },
  currentUserId: number | null,
  blockedIds: number[],
): Promise<{ allowed: boolean; status: number; code: string; message: string }> {
  if (currentUserId !== null && blockedIds.includes(target.id)) {
    return { allowed: false, status: 404, code: 'NOT_FOUND', message: 'User not found.' };
  }
  const isOwn = currentUserId !== null && currentUserId === target.id;
  if (isOwn) return { allowed: true, status: 200, code: '', message: '' };

  const visibility = target.profile?.profileVisibility ?? 'public';
  if (visibility === 'private') {
    return { allowed: false, status: 403, code: 'FORBIDDEN', message: 'This profile is private.' };
  }
  if (visibility === 'followers') {
    if (currentUserId === null) {
      return {
        allowed: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'This profile is visible to followers only.',
      };
    }
    const follow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: currentUserId, followingId: target.id } },
    });
    if (!follow) {
      return {
        allowed: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'This profile is visible to followers only.',
      };
    }
  }
  return { allowed: true, status: 200, code: '', message: '' };
}

usersRouter.get('/:username/followers', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const target = await prisma.user.findFirst({
      where: { username: String(req.params.username).toLowerCase(), isActive: true, isSuspended: false },
      include: { profile: true },
    });
    if (!target) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }

    const blockedIds = await getBlockedIdsFor(currentUserId ?? undefined);
    const access = await canViewFollowList(target, currentUserId, blockedIds);
    if (!access.allowed) {
      return errorResponse(res, access.code, access.message, access.status);
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 24)), 50);

    const where = {
      followingId: target.id,
      ...(blockedIds.length > 0 ? { followerId: { notIn: blockedIds } } : {}),
      follower: {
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

    const [total, rows] = await Promise.all([
      prisma.follow.count({ where }),
      prisma.follow.findMany({
        where,
        include: { follower: { include: { profile: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      rows.map((r) => serializeUserSummary(r.follower)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

usersRouter.get('/:username/following', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const target = await prisma.user.findFirst({
      where: { username: String(req.params.username).toLowerCase(), isActive: true, isSuspended: false },
      include: { profile: true },
    });
    if (!target) {
      return errorResponse(res, 'NOT_FOUND', 'User not found.', 404);
    }

    const blockedIds = await getBlockedIdsFor(currentUserId ?? undefined);
    const access = await canViewFollowList(target, currentUserId, blockedIds);
    if (!access.allowed) {
      return errorResponse(res, access.code, access.message, access.status);
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 24)), 50);

    const where = {
      followerId: target.id,
      ...(blockedIds.length > 0 ? { followingId: { notIn: blockedIds } } : {}),
      following: {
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

    const [total, rows] = await Promise.all([
      prisma.follow.count({ where }),
      prisma.follow.findMany({
        where,
        include: { following: { include: { profile: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      rows.map((r) => serializeUserSummary(r.following)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});
