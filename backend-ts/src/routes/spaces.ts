import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth.js';
import { deleteMediaAsset } from '../services/storage.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { createNotification } from '../utils/notifications.js';
import {
  serializeProject,
  serializeRecord,
  serializeRecordComment,
  serializeSpace,
} from '../utils/serializers.js';

export const spacesRouter = Router();

function slugify(text: string): string {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'item';
}

function parseDate(val?: string | null): Date {
  if (!val) return new Date();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function parseTagsInput(raw: unknown): string[] {
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 12);
  }
  if (Array.isArray(raw)) {
    return raw
      .map((t) => String(t).trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 12);
  }
  return [];
}

async function isFollowing(followerId: number, followingId: number): Promise<boolean> {
  const row = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId } },
  });
  return row !== null;
}

async function canViewSpace(
  space: { userId: number; visibility: string },
  currentUserId: number | null,
): Promise<boolean> {
  if (currentUserId !== null && currentUserId === space.userId) return true;
  if (space.visibility === 'public') return true;
  if (space.visibility === 'followers' && currentUserId !== null) {
    return isFollowing(currentUserId, space.userId);
  }
  return false;
}

async function canViewProject(
  project: { userId: number; visibility: string; hobbySpace: { userId: number; visibility: string } },
  currentUserId: number | null,
): Promise<boolean> {
  if (currentUserId !== null && currentUserId === project.userId) return true;
  if (!(await canViewSpace(project.hobbySpace, currentUserId))) return false;
  if (project.visibility === 'public') return true;
  if (project.visibility === 'followers' && currentUserId !== null) {
    return isFollowing(currentUserId, project.userId);
  }
  return false;
}

export async function canViewRecord(
  record: {
    userId: number;
    visibility: string;
    isRemoved: boolean;
    hobbySpace: { userId: number; visibility: string };
  },
  currentUserId: number | null,
): Promise<boolean> {
  if (record.isRemoved) return false;
  if (currentUserId !== null && currentUserId === record.userId) return true;
  if (!(await canViewSpace(record.hobbySpace, currentUserId))) return false;
  if (record.visibility === 'public') return true;
  if (record.visibility === 'followers' && currentUserId !== null) {
    return isFollowing(currentUserId, record.userId);
  }
  return false;
}

async function syncRecordTags(recordId: number, userId: number, rawTags: unknown) {
  await prisma.recordTag.deleteMany({ where: { recordId } });
  const names = parseTagsInput(rawTags);
  const seen = new Set<string>();

  for (const name of names) {
    const slug = slugify(name).slice(0, 64);
    if (seen.has(slug)) continue;
    seen.add(slug);

    let tag = await prisma.customTag.findUnique({
      where: { userId_slug: { userId, slug } },
    });
    if (!tag) {
      tag = await prisma.customTag.create({
        data: { userId, name: name.slice(0, 64), slug },
      });
    }
    await prisma.recordTag.create({
      data: { recordId, tagId: tag.id },
    });
  }
}

export const RECORD_INCLUDE = {
  hobbySpace: { select: { id: true, name: true, userId: true, visibility: true } },
  project: { select: { id: true, title: true } },
  owner: { include: { profile: true } },
  media: { orderBy: { sortOrder: 'asc' as const } },
  recordTags: { include: { tag: true } },
  likes: { select: { userId: true } },
  comments: { select: { isRemoved: true } },
};

// -------------------- HOBBY SPACES --------------------

spacesRouter.get('/spaces', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const visibility = String(req.query.visibility || 'all').trim();
    const where: { userId: number; visibility?: string } = { userId: req.user!.id };
    if (['private', 'public', 'followers'].includes(visibility)) {
      where.visibility = visibility;
    }

    const spaces = await prisma.hobbySpace.findMany({
      where,
      include: {
        owner: { include: { profile: true } },
        records: { select: { visibility: true, isRemoved: true } },
        projects: { select: { visibility: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return ok(
      res,
      spaces.map((s) => serializeSpace(s, req.user!.id)),
    );
  } catch (err) {
    return next(err);
  }
});

spacesRouter.get('/spaces/public', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 18)), 50);

    let blockedIds: number[] = [];
    if (currentUserId !== null) {
      const blocks = await prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
        select: { blockerId: true, blockedId: true },
      });
      blockedIds = blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId));
    }

    const where = {
      visibility: 'public',
      ...(blockedIds.length > 0 ? { userId: { notIn: blockedIds } } : {}),
      owner: { is: { isActive: true, isSuspended: false } },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [total, spaces] = await Promise.all([
      prisma.hobbySpace.count({ where }),
      prisma.hobbySpace.findMany({
        where,
        include: {
          owner: { include: { profile: true } },
          records: { select: { visibility: true, isRemoved: true } },
          projects: { select: { visibility: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      spaces.map((s) => serializeSpace(s, req.user?.id ?? null)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

spacesRouter.post('/spaces', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const name = String(body.name || '').trim();
    if (!name) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Hobby name is required.');
    }

    const visibility = ['private', 'public', 'followers'].includes(body.visibility)
      ? String(body.visibility)
      : 'private';

    const space = await prisma.hobbySpace.create({
      data: {
        userId: req.user!.id,
        name: name.slice(0, 120),
        slug: slugify(name).slice(0, 140),
        description: String(body.description || '').trim(),
        coverUrl: body.cover_url || null,
        icon: String(body.icon || 'sparkles').trim().slice(0, 64),
        startedAt: parseDate(body.started_at),
        visibility,
        tags: parseTagsInput(body.tags),
      },
      include: {
        owner: { include: { profile: true } },
        records: { select: { visibility: true, isRemoved: true } },
        projects: { select: { visibility: true } },
      },
    });

    return created(res, serializeSpace(space, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.get('/spaces/:id', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const spaceId = Number(req.params.id);
    if (!Number.isInteger(spaceId)) {
      return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
    }

    const space = await prisma.hobbySpace.findUnique({
      where: { id: spaceId },
      include: {
        owner: { include: { profile: true } },
        records: { select: { visibility: true, isRemoved: true } },
        projects: { select: { visibility: true } },
      },
    });

    if (!space) {
      return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
    }
    if (!(await canViewSpace(space, req.user?.id ?? null))) {
      return errorResponse(res, 'FORBIDDEN', 'This hobby space is private.', 403);
    }

    return ok(res, serializeSpace(space, req.user?.id ?? null));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.put('/spaces/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const spaceId = Number(req.params.id);
    const space = Number.isInteger(spaceId)
      ? await prisma.hobbySpace.findUnique({ where: { id: spaceId } })
      : null;
    if (!space) {
      return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
    }
    if (space.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot modify this hobby space.', 403);
    }

    const body = req.body ?? {};
    const nextName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 120)
        : undefined;

    const updated = await prisma.hobbySpace.update({
      where: { id: spaceId },
      data: {
        ...(nextName ? { name: nextName, slug: slugify(nextName).slice(0, 140) } : {}),
        ...('description' in body ? { description: String(body.description || '').trim() } : {}),
        ...('cover_url' in body ? { coverUrl: body.cover_url || null } : {}),
        ...(body.icon ? { icon: String(body.icon).trim().slice(0, 64) } : {}),
        ...(body.started_at ? { startedAt: parseDate(body.started_at) } : {}),
        ...(['private', 'public', 'followers'].includes(body.visibility)
          ? { visibility: body.visibility }
          : {}),
        ...('tags' in body ? { tags: parseTagsInput(body.tags) } : {}),
      },
      include: {
        owner: { include: { profile: true } },
        records: { select: { visibility: true, isRemoved: true } },
        projects: { select: { visibility: true } },
      },
    });

    return ok(res, serializeSpace(updated, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.delete('/spaces/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const spaceId = Number(req.params.id);
    const space = Number.isInteger(spaceId)
      ? await prisma.hobbySpace.findUnique({ where: { id: spaceId } })
      : null;
    if (!space) {
      return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
    }
    if (space.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this hobby space.', 403);
    }

    const spaceMedia = await prisma.recordMedia.findMany({
      where: { record: { hobbySpaceId: spaceId } },
      select: { provider: true, publicId: true, mediaType: true },
    });

    await prisma.hobbySpace.delete({ where: { id: spaceId } });

    for (const m of spaceMedia) {
      await deleteMediaAsset(m.provider, m.publicId, m.mediaType);
    }
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

// -------------------- PROJECTS --------------------

spacesRouter.get('/projects', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const spaceId = req.query.space_id ? Number(req.query.space_id) : null;
    const scope = String(req.query.scope || 'mine').trim();
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 24)), 50);

    let blockedIds: number[] = [];
    if (currentUserId !== null) {
      const blocks = await prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
        select: { blockerId: true, blockedId: true },
      });
      blockedIds = blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId));
    }

    const searchFilter = q
      ? {
          OR: [
            { title: { contains: q, mode: 'insensitive' as const } },
            { description: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {};

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let where: any;
    if (spaceId !== null && Number.isInteger(spaceId)) {
      const space = await prisma.hobbySpace.findUnique({ where: { id: spaceId } });
      if (!space) {
        return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
      }
      if (!(await canViewSpace(space, currentUserId))) {
        return errorResponse(res, 'FORBIDDEN', 'This hobby space is private.', 403);
      }
      const isOwner = currentUserId === space.userId;
      where = {
        hobbySpaceId: spaceId,
        ...(isOwner ? {} : { visibility: 'public' }),
        ...searchFilter,
      };
    } else if (scope === 'public' || currentUserId === null) {
      where = {
        visibility: 'public',
        hobbySpace: { is: { visibility: 'public' } },
        ...(blockedIds.length > 0 ? { userId: { notIn: blockedIds } } : {}),
        owner: { is: { isActive: true, isSuspended: false } },
        ...searchFilter,
      };
    } else {
      where = {
        userId: currentUserId,
        ...searchFilter,
      };
    }

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        include: {
          hobbySpace: { select: { name: true } },
          owner: { include: { profile: true } },
          records: { select: { visibility: true, isRemoved: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      projects.map((p) => serializeProject(p, currentUserId)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

spacesRouter.post('/projects', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const spaceId = Number(body.hobby_space_id);
    const title = String(body.title || '').trim();
    if (!Number.isInteger(spaceId) || !title) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Hobby space and project title are required.');
    }

    const space = await prisma.hobbySpace.findUnique({ where: { id: spaceId } });
    if (!space || space.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'Invalid hobby space.', 403);
    }

    const visibility = ['private', 'public', 'followers'].includes(body.visibility)
      ? String(body.visibility)
      : space.visibility;
    const status = ['active', 'completed', 'paused'].includes(body.status)
      ? String(body.status)
      : 'active';

    const project = await prisma.project.create({
      data: {
        hobbySpaceId: space.id,
        userId: req.user!.id,
        title: title.slice(0, 180),
        description: String(body.description || '').trim(),
        coverUrl: body.cover_url || null,
        status,
        visibility,
      },
      include: {
        hobbySpace: { select: { name: true } },
        owner: { include: { profile: true } },
        records: { select: { visibility: true, isRemoved: true } },
      },
    });

    return created(res, serializeProject(project, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.get('/projects/:id', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const projectId = Number(req.params.id);
    const project = Number.isInteger(projectId)
      ? await prisma.project.findUnique({
          where: { id: projectId },
          include: {
            hobbySpace: { select: { id: true, name: true, userId: true, visibility: true } },
            owner: { include: { profile: true } },
            records: {
              where: { isRemoved: false },
              include: RECORD_INCLUDE,
              orderBy: [{ activityDate: 'desc' }, { createdAt: 'desc' }],
            },
          },
        })
      : null;

    if (!project) {
      return errorResponse(res, 'NOT_FOUND', 'Project not found.', 404);
    }
    if (!(await canViewProject(project, currentUserId))) {
      return errorResponse(res, 'FORBIDDEN', 'This project is private.', 403);
    }

    const visibleRecords = [];
    for (const r of project.records) {
      if (await canViewRecord(r, currentUserId)) {
        visibleRecords.push(serializeRecord(r, currentUserId));
      }
    }

    return ok(res, {
      ...serializeProject(project, currentUserId),
      records: visibleRecords,
    });
  } catch (err) {
    return next(err);
  }
});

spacesRouter.put('/projects/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const projectId = Number(req.params.id);
    const project = Number.isInteger(projectId)
      ? await prisma.project.findUnique({ where: { id: projectId } })
      : null;
    if (!project) {
      return errorResponse(res, 'NOT_FOUND', 'Project not found.', 404);
    }
    if (project.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot modify this project.', 403);
    }

    const body = req.body ?? {};
    const updated = await prisma.project.update({
      where: { id: projectId },
      data: {
        ...(typeof body.title === 'string' && body.title.trim()
          ? { title: body.title.trim().slice(0, 180) }
          : {}),
        ...('description' in body ? { description: String(body.description || '').trim() } : {}),
        ...(['active', 'completed', 'paused'].includes(body.status) ? { status: body.status } : {}),
        ...(['private', 'public', 'followers'].includes(body.visibility)
          ? { visibility: body.visibility }
          : {}),
        ...('cover_url' in body ? { coverUrl: body.cover_url || null } : {}),
      },
      include: {
        hobbySpace: { select: { name: true } },
        owner: { include: { profile: true } },
        records: { select: { visibility: true, isRemoved: true } },
      },
    });

    return ok(res, serializeProject(updated, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.delete('/projects/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const projectId = Number(req.params.id);
    const project = Number.isInteger(projectId)
      ? await prisma.project.findUnique({ where: { id: projectId } })
      : null;
    if (!project) {
      return errorResponse(res, 'NOT_FOUND', 'Project not found.', 404);
    }
    if (project.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this project.', 403);
    }

    await prisma.project.delete({ where: { id: projectId } });
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

// -------------------- HOBBY RECORDS --------------------

spacesRouter.get('/records', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const spaceId = req.query.space_id ? Number(req.query.space_id) : null;
    const projectId = req.query.project_id ? Number(req.query.project_id) : null;
    const scope = String(req.query.scope || 'mine').trim();
    const tag = String(req.query.tag || '').trim().toLowerCase();
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 15)), 50);

    let blockedIds: number[] = [];
    if (currentUserId !== null) {
      const blocks = await prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
        select: { blockerId: true, blockedId: true },
      });
      blockedIds = blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId));
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {
      isRemoved: false,
      ...(blockedIds.length > 0 ? { userId: { notIn: blockedIds } } : {}),
    };

    if (spaceId !== null && Number.isInteger(spaceId)) {
      const space = await prisma.hobbySpace.findUnique({ where: { id: spaceId } });
      if (!space) {
        return errorResponse(res, 'NOT_FOUND', 'Hobby space not found.', 404);
      }
      if (!(await canViewSpace(space, currentUserId))) {
        return errorResponse(res, 'FORBIDDEN', 'This hobby space is private.', 403);
      }
      where.hobbySpaceId = spaceId;
      if (currentUserId !== space.userId) {
        where.visibility = 'public';
      }
    } else if (projectId !== null && Number.isInteger(projectId)) {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        include: { hobbySpace: { select: { userId: true, visibility: true } } },
      });
      if (!project || !(await canViewProject(project, currentUserId))) {
        return errorResponse(res, 'FORBIDDEN', 'This project is private or unavailable.', 403);
      }
      where.projectId = projectId;
      if (currentUserId !== project.userId) {
        where.visibility = 'public';
      }
    } else if (scope === 'mine' && currentUserId !== null) {
      where.userId = currentUserId;
    } else if (scope === 'following' && currentUserId !== null) {
      const follows = await prisma.follow.findMany({
        where: { followerId: currentUserId },
        select: { followingId: true },
      });
      const followingIds = follows
        .map((f) => f.followingId)
        .filter((id) => !blockedIds.includes(id));
      where.userId = { in: followingIds };
      where.visibility = { in: ['public', 'followers'] };
      where.hobbySpace = { is: { visibility: { in: ['public', 'followers'] } } };
    } else {
      where.visibility = 'public';
      where.hobbySpace = { is: { visibility: 'public' } };
      where.owner = { is: { isActive: true, isSuspended: false } };
    }

    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { recordTags: { some: { tag: { name: { contains: q, mode: 'insensitive' } } } } },
      ];
    }

    if (tag) {
      where.recordTags = { some: { tag: { slug: slugify(tag) } } };
    }

    const [total, items] = await Promise.all([
      prisma.hobbyRecord.count({ where }),
      prisma.hobbyRecord.findMany({
        where,
        include: RECORD_INCLUDE,
        orderBy: [{ activityDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      items.map((r) => serializeRecord(r, currentUserId)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

spacesRouter.post('/records', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const spaceId = Number(body.hobby_space_id);
    if (!Number.isInteger(spaceId)) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Please choose a Hobby Space for this record.');
    }

    const space = await prisma.hobbySpace.findUnique({ where: { id: spaceId } });
    if (!space || space.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'Invalid hobby space.', 403);
    }

    const title = String(body.title || '').trim();
    const notes = String(body.notes || '').trim();
    const mediaItems = Array.isArray(body.media) ? body.media : [];
    if (!title && !notes && mediaItems.length === 0) {
      return errorResponse(
        res,
        'VALIDATION_ERROR',
        'Add a title, some notes, or a photo/video to save this record.',
      );
    }

    let projectId: number | null = null;
    if (body.project_id) {
      const pid = Number(body.project_id);
      const proj = Number.isInteger(pid)
        ? await prisma.project.findUnique({ where: { id: pid } })
        : null;
      if (!proj || proj.userId !== req.user!.id || proj.hobbySpaceId !== space.id) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Invalid project for this hobby space.');
      }
      projectId = proj.id;
    }

    const visibility = ['private', 'public', 'followers'].includes(body.visibility)
      ? String(body.visibility)
      : space.visibility;

    const record = await prisma.hobbyRecord.create({
      data: {
        hobbySpaceId: space.id,
        projectId,
        userId: req.user!.id,
        title: title.slice(0, 200),
        notes,
        recordType: body.record_type ? String(body.record_type).trim().slice(0, 40) : null,
        externalLink: body.external_link ? String(body.external_link).trim().slice(0, 512) : null,
        activityDate: parseDate(body.activity_date),
        visibility,
        media: {
          create: mediaItems
            .slice(0, 8)
            .filter((m: Record<string, unknown>) => Boolean(m?.url))
            .map((m: Record<string, unknown>, idx: number) => ({
              provider: String(m.provider || 'local'),
              publicId: m.public_id ? String(m.public_id) : null,
              mediaType: String(m.media_type || 'image'),
              url: String(m.url),
              mimeType: String(m.mime_type || 'image/jpeg'),
              format: m.format ? String(m.format) : null,
              fileSize: Number(m.file_size || 0),
              width: m.width ? Number(m.width) : null,
              height: m.height ? Number(m.height) : null,
              duration: m.duration ? Number(m.duration) : null,
              sortOrder: idx,
            })),
        },
      },
    });

    await syncRecordTags(record.id, req.user!.id, body.tags);

    const full = await prisma.hobbyRecord.findUniqueOrThrow({
      where: { id: record.id },
      include: RECORD_INCLUDE,
    });
    return created(res, serializeRecord(full, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.get('/records/:id', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({
          where: { id: recordId },
          include: RECORD_INCLUDE,
        })
      : null;

    if (!record || record.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }
    if (!(await canViewRecord(record, currentUserId))) {
      return errorResponse(res, 'FORBIDDEN', 'This record is private.', 403);
    }

    return ok(res, serializeRecord(record, currentUserId));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.put('/records/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({ where: { id: recordId } })
      : null;

    if (!record || record.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }
    if (record.userId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot edit this record.', 403);
    }

    const body = req.body ?? {};
    let nextProjectId: number | null | undefined;
    if ('project_id' in body) {
      if (body.project_id) {
        const pid = Number(body.project_id);
        const proj = Number.isInteger(pid)
          ? await prisma.project.findUnique({ where: { id: pid } })
          : null;
        if (!proj || proj.userId !== req.user!.id || proj.hobbySpaceId !== record.hobbySpaceId) {
          return errorResponse(res, 'VALIDATION_ERROR', 'Invalid project for this hobby space.');
        }
        nextProjectId = proj.id;
      } else {
        nextProjectId = null;
      }
    }

    await prisma.hobbyRecord.update({
      where: { id: recordId },
      data: {
        ...('title' in body ? { title: String(body.title || '').trim().slice(0, 200) } : {}),
        ...('notes' in body ? { notes: String(body.notes || '').trim() } : {}),
        ...('record_type' in body
          ? { recordType: body.record_type ? String(body.record_type).trim().slice(0, 40) : null }
          : {}),
        ...('external_link' in body
          ? { externalLink: body.external_link ? String(body.external_link).trim().slice(0, 512) : null }
          : {}),
        ...(body.activity_date ? { activityDate: parseDate(body.activity_date) } : {}),
        ...(['private', 'public', 'followers'].includes(body.visibility)
          ? { visibility: body.visibility }
          : {}),
        ...(nextProjectId !== undefined ? { projectId: nextProjectId } : {}),
      },
    });

    if ('tags' in body) {
      await syncRecordTags(recordId, req.user!.id, body.tags);
    }

    const updated = await prisma.hobbyRecord.findUniqueOrThrow({
      where: { id: recordId },
      include: RECORD_INCLUDE,
    });
    return ok(res, serializeRecord(updated, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.delete('/records/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({ where: { id: recordId } })
      : null;

    if (!record || record.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }
    if (record.userId !== req.user!.id && req.user!.role !== 'admin') {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this record.', 403);
    }

    const recordMedia = await prisma.recordMedia.findMany({
      where: { recordId },
      select: { provider: true, publicId: true, mediaType: true },
    });

    await prisma.hobbyRecord.update({
      where: { id: recordId },
      data: { isRemoved: true },
    });

    for (const m of recordMedia) {
      await deleteMediaAsset(m.provider, m.publicId, m.mediaType);
    }
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

// -------------------- CUSTOM TAGS --------------------

spacesRouter.get('/tags', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const tags = await prisma.customTag.findMany({
      where: { userId: req.user!.id },
      orderBy: { name: 'asc' },
    });
    return ok(
      res,
      tags.map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
    );
  } catch (err) {
    return next(err);
  }
});

// -------------------- RECORD LIKES & COMMENTS --------------------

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

spacesRouter.post('/records/:id/like', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({
          where: { id: recordId },
          include: { hobbySpace: { select: { userId: true, visibility: true } } },
        })
      : null;

    if (
      !record ||
      !(await canViewRecord(record, req.user!.id)) ||
      (await isBlockedBetween(req.user!.id, record.userId))
    ) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }

    const existing = await prisma.recordLike.findUnique({
      where: { recordId_userId: { recordId: record.id, userId: req.user!.id } },
    });
    if (!existing) {
      await prisma.recordLike.create({
        data: { recordId: record.id, userId: req.user!.id },
      });
      const profile = await prisma.userProfile.findUnique({ where: { userId: req.user!.id } });
      await createNotification({
        recipientId: record.userId,
        actorId: req.user!.id,
        notificationType: 'like',
        summary: `${profile?.fullName ?? req.user!.username} liked your hobby record.`,
        entityType: 'record',
        entityId: record.id,
      });
    }

    const likeCount = await prisma.recordLike.count({ where: { recordId: record.id } });
    return ok(res, { liked_by_me: true, like_count: likeCount });
  } catch (err) {
    return next(err);
  }
});

spacesRouter.delete('/records/:id/like', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({ where: { id: recordId } })
      : null;
    if (!record || record.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }

    await prisma.recordLike.deleteMany({
      where: { recordId: record.id, userId: req.user!.id },
    });
    const likeCount = await prisma.recordLike.count({ where: { recordId: record.id } });
    return ok(res, { liked_by_me: false, like_count: likeCount });
  } catch (err) {
    return next(err);
  }
});

spacesRouter.get('/records/:id/comments', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({
          where: { id: recordId },
          include: { hobbySpace: { select: { userId: true, visibility: true } } },
        })
      : null;

    if (
      !record ||
      !(await canViewRecord(record, currentUserId)) ||
      (await isBlockedBetween(currentUserId, record.userId))
    ) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }

    let blockedIds: number[] = [];
    if (currentUserId !== null) {
      const blocks = await prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
        select: { blockerId: true, blockedId: true },
      });
      blockedIds = blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId));
    }

    const topLevel = await prisma.recordComment.findMany({
      where: {
        recordId: record.id,
        parentId: null,
        isRemoved: false,
        ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
        author: { is: { isActive: true, isSuspended: false } },
      },
      include: {
        author: { include: { profile: true } },
        replies: {
          where: {
            isRemoved: false,
            ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
            author: { is: { isActive: true, isSuspended: false } },
          },
          include: { author: { include: { profile: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return ok(
      res,
      topLevel.map((c) => serializeRecordComment(c)),
    );
  } catch (err) {
    return next(err);
  }
});

spacesRouter.post('/records/:id/comments', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const recordId = Number(req.params.id);
    const record = Number.isInteger(recordId)
      ? await prisma.hobbyRecord.findUnique({
          where: { id: recordId },
          include: { hobbySpace: { select: { userId: true, visibility: true } } },
        })
      : null;

    if (
      !record ||
      !(await canViewRecord(record, req.user!.id)) ||
      (await isBlockedBetween(req.user!.id, record.userId))
    ) {
      return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
    }

    const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!bodyText) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Comment cannot be empty.');
    }

    let parentId: number | null = null;
    if (req.body?.parent_id !== undefined && req.body?.parent_id !== null) {
      const parsedParent = Number(req.body.parent_id);
      const parent = Number.isInteger(parsedParent)
        ? await prisma.recordComment.findFirst({
            where: { id: parsedParent, recordId: record.id, isRemoved: false },
          })
        : null;
      if (!parent) {
        return errorResponse(res, 'NOT_FOUND', 'Parent comment not found.', 404);
      }
      parentId = parent.id;
    }

    const comment = await prisma.recordComment.create({
      data: {
        recordId: record.id,
        authorId: req.user!.id,
        parentId,
        body: bodyText,
      },
      include: {
        author: { include: { profile: true } },
        replies: { include: { author: { include: { profile: true } } } },
      },
    });

    const profile = await prisma.userProfile.findUnique({ where: { userId: req.user!.id } });
    await createNotification({
      recipientId: record.userId,
      actorId: req.user!.id,
      notificationType: parentId ? 'reply' : 'comment',
      summary: `${profile?.fullName ?? req.user!.username} commented on your hobby record.`,
      entityType: 'record',
      entityId: record.id,
    });

    return created(res, serializeRecordComment(comment));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.put('/records/comments/:commentId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const commentId = Number(req.params.commentId);
    const comment = Number.isInteger(commentId)
      ? await prisma.recordComment.findUnique({
          where: { id: commentId },
          include: {
            author: { include: { profile: true } },
            replies: {
              where: { isRemoved: false },
              include: { author: { include: { profile: true } } },
            },
          },
        })
      : null;

    if (!comment || comment.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Comment not found.', 404);
    }
    if (comment.authorId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot edit this comment.', 403);
    }

    const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!bodyText) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Comment cannot be empty.');
    }

    const updated = await prisma.recordComment.update({
      where: { id: comment.id },
      data: { body: bodyText },
      include: {
        author: { include: { profile: true } },
        replies: {
          where: { isRemoved: false },
          include: { author: { include: { profile: true } } },
        },
      },
    });
    return ok(res, serializeRecordComment(updated));
  } catch (err) {
    return next(err);
  }
});

spacesRouter.delete('/records/comments/:commentId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const commentId = Number(req.params.commentId);
    const comment = Number.isInteger(commentId)
      ? await prisma.recordComment.findUnique({
          where: { id: commentId },
          include: { record: { select: { userId: true } } },
        })
      : null;

    if (!comment || comment.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Comment not found.', 404);
    }
    if (
      comment.authorId !== req.user!.id &&
      comment.record.userId !== req.user!.id &&
      req.user!.role !== 'admin'
    ) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this comment.', 403);
    }

    await prisma.recordComment.update({
      where: { id: comment.id },
      data: { isRemoved: true },
    });
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});
