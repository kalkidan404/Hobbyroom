import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth } from '../middleware/auth.js';
import { errorResponse, ok } from '../utils/responses.js';
import {
  serializeCategory,
  serializeCommunity,
  serializeHobby,
  serializeProject,
  serializeRecord,
  serializeSpace,
  serializeUserSummary,
} from '../utils/serializers.js';

export const hobbiesRouter = Router();

async function getBlockedIdsFor(userId?: number | null): Promise<number[]> {
  if (!userId) return [];
  const rows = await prisma.blockedUser.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

hobbiesRouter.get('/categories', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      include: { _count: { select: { hobbies: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return ok(res, categories.map((c) => serializeCategory(c)));
  } catch (err) {
    return next(err);
  }
});

hobbiesRouter.get('/categories/:slug', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const category = await prisma.category.findUnique({
      where: { slug },
      include: {
        hobbies: {
          include: {
            category: true,
            _count: { select: { communities: true, userHobbies: true } },
          },
          orderBy: { name: 'asc' },
        },
      },
    });
    if (!category) {
      return errorResponse(res, 'NOT_FOUND', 'Category not found.', 404);
    }

    const hobbyIds = category.hobbies.map((h) => h.id);
    const communities =
      hobbyIds.length > 0
        ? await prisma.community.findMany({
            where: { hobbyId: { in: hobbyIds } },
            include: {
              hobby: { include: { category: true } },
              members: { select: { userId: true } },
              _count: { select: { members: true } },
            },
            orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
          })
        : [];

    const currentUserId = req.user?.id ?? null;
    return ok(res, {
      ...serializeCategory(category),
      hobbies: category.hobbies.map((h) => serializeHobby(h)),
      communities: communities.map((c) => serializeCommunity(c, currentUserId)),
    });
  } catch (err) {
    return next(err);
  }
});

hobbiesRouter.get('/hobbies', async (req, res, next) => {
  try {
    const categorySlug = String(req.query.category || '').trim();
    const q = String(req.query.q || '').trim();

    let categoryId: number | undefined;
    if (categorySlug) {
      const cat = await prisma.category.findUnique({ where: { slug: categorySlug } });
      if (!cat) {
        return ok(res, []);
      }
      categoryId = cat.id;
    }

    const hobbies = await prisma.hobby.findMany({
      where: {
        ...(categoryId !== undefined ? { categoryId } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { description: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      include: {
        category: true,
        _count: { select: { communities: true, userHobbies: true } },
      },
      orderBy: { name: 'asc' },
    });

    return ok(res, hobbies.map((h) => serializeHobby(h)));
  } catch (err) {
    return next(err);
  }
});

hobbiesRouter.get('/hobbies/:slug', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const hobby = await prisma.hobby.findUnique({
      where: { slug },
      include: {
        category: true,
        _count: { select: { communities: true, userHobbies: true } },
        communities: {
          include: {
            hobby: { include: { category: true } },
            members: { select: { userId: true } },
            _count: { select: { members: true } },
          },
          orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!hobby) {
      return errorResponse(res, 'NOT_FOUND', 'Hobby not found.', 404);
    }

    const currentUserId = req.user?.id ?? null;
    return ok(res, {
      ...serializeHobby(hobby),
      communities: hobby.communities.map((c) => serializeCommunity(c, currentUserId)),
    });
  } catch (err) {
    return next(err);
  }
});

hobbiesRouter.get('/search', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const q = String(req.query.q || '').trim();
    const categorySlug = String(req.query.category || '').trim();
    const hobbySlug = String(req.query.hobby || '').trim();
    const limit = Math.min(Math.max(1, Number(req.query.limit || 8)), 25);

    if (!q && !categorySlug && !hobbySlug) {
      return ok(res, {
        hobbies: [],
        spaces: [],
        records: [],
        projects: [],
        people: [],
        communities: [],
      });
    }

    const blockedIds = await getBlockedIdsFor(currentUserId);
    const excludeUserIds = new Set<number>(blockedIds);

    let categoryId: number | undefined;
    if (categorySlug) {
      const cat = await prisma.category.findUnique({ where: { slug: categorySlug } });
      if (cat) categoryId = cat.id;
    }

    let hobbyId: number | undefined;
    if (hobbySlug) {
      const h = await prisma.hobby.findUnique({ where: { slug: hobbySlug } });
      if (h) hobbyId = h.id;
    }

    const [hobbies, spaces, records, projects, people, communities] = await Promise.all([
      prisma.hobby.findMany({
        where: {
          ...(categoryId !== undefined ? { categoryId } : {}),
          ...(hobbyId !== undefined ? { id: hobbyId } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: 'insensitive' as const } },
                  { description: { contains: q, mode: 'insensitive' as const } },
                ],
              }
            : {}),
        },
        include: {
          category: true,
          _count: { select: { communities: true, userHobbies: true } },
        },
        orderBy: { name: 'asc' },
        take: limit,
      }),
      q
        ? prisma.hobbySpace.findMany({
            where: {
              visibility: 'public',
              ...(excludeUserIds.size > 0
                ? { userId: { notIn: Array.from(excludeUserIds) } }
                : {}),
              owner: {
                is: {
                  isActive: true,
                  isSuspended: false,
                  NOT: { profile: { is: { profileVisibility: { in: ['private', 'followers'] } } } },
                },
              },
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { description: { contains: q, mode: 'insensitive' as const } },
              ],
            },
            include: {
              owner: { include: { profile: true } },
              records: { select: { visibility: true, isRemoved: true } },
              projects: { select: { visibility: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
        : Promise.resolve([]),
      q
        ? prisma.hobbyRecord.findMany({
            where: {
              isRemoved: false,
              visibility: 'public',
              hobbySpace: { is: { visibility: 'public' } },
              ...(excludeUserIds.size > 0
                ? { userId: { notIn: Array.from(excludeUserIds) } }
                : {}),
              owner: {
                is: {
                  isActive: true,
                  isSuspended: false,
                  NOT: { profile: { is: { profileVisibility: { in: ['private', 'followers'] } } } },
                },
              },
              AND: [
                { OR: [{ projectId: null }, { project: { is: { visibility: 'public' } } }] },
                {
                  OR: [
                    { title: { contains: q, mode: 'insensitive' as const } },
                    { notes: { contains: q, mode: 'insensitive' as const } },
                    {
                      recordTags: {
                        some: { tag: { name: { contains: q, mode: 'insensitive' as const } } },
                      },
                    },
                  ],
                },
              ],
            },
            include: {
              hobbySpace: { select: { id: true, name: true, userId: true, visibility: true } },
              project: { select: { id: true, title: true } },
              owner: { include: { profile: true } },
              media: { orderBy: { sortOrder: 'asc' as const } },
              recordTags: { include: { tag: true } },
              likes: { select: { userId: true } },
              comments: { select: { isRemoved: true } },
            },
            orderBy: [{ activityDate: 'desc' }, { createdAt: 'desc' }],
            take: limit,
          })
        : Promise.resolve([]),
      q
        ? prisma.project.findMany({
            where: {
              visibility: 'public',
              hobbySpace: { is: { visibility: 'public' } },
              ...(excludeUserIds.size > 0
                ? { userId: { notIn: Array.from(excludeUserIds) } }
                : {}),
              owner: {
                is: {
                  isActive: true,
                  isSuspended: false,
                  NOT: { profile: { is: { profileVisibility: { in: ['private', 'followers'] } } } },
                },
              },
              OR: [
                { title: { contains: q, mode: 'insensitive' as const } },
                { description: { contains: q, mode: 'insensitive' as const } },
              ],
            },
            include: {
              hobbySpace: { select: { name: true } },
              owner: { include: { profile: true } },
              records: { select: { visibility: true, isRemoved: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
        : Promise.resolve([]),
      prisma.user.findMany({
        where: {
          isActive: true,
          isSuspended: false,
          NOT: { profile: { is: { profileVisibility: 'private' } } },
          ...(excludeUserIds.size > 0
            ? { id: { notIn: Array.from(excludeUserIds) } }
            : {}),
          ...(hobbyId !== undefined
            ? { userHobbies: { some: { hobbyId } } }
            : categoryId !== undefined
              ? { userHobbies: { some: { hobby: { categoryId } } } }
              : {}),
          ...(q
            ? {
                OR: [
                  { username: { contains: q, mode: 'insensitive' as const } },
                  { profile: { is: { fullName: { contains: q, mode: 'insensitive' as const } } } },
                  { profile: { is: { bio: { contains: q, mode: 'insensitive' as const } } } },
                ],
              }
            : {}),
        },
        include: { profile: true },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.community.findMany({
        where: {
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
        },
        include: {
          hobby: { include: { category: true } },
          members: { select: { userId: true } },
          _count: { select: { members: true } },
        },
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        take: limit,
      }),
    ]);

    return ok(res, {
      hobbies: hobbies.map((h) => serializeHobby(h)),
      spaces: spaces.map((s) => serializeSpace(s, currentUserId)),
      records: records.map((r) => serializeRecord(r, currentUserId)),
      projects: projects.map((p) => serializeProject(p, currentUserId)),
      people: people.map((u) => serializeUserSummary(u)),
      communities: communities.map((c) => serializeCommunity(c, currentUserId)),
    });
  } catch (err) {
    return next(err);
  }
});
