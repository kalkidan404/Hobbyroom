import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth.js';
import { deleteMediaAsset, normalizeStoredCloudinaryUrl } from '../services/storage.js';
import { createNotification } from '../utils/notifications.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { serializePost, serializePostComment } from '../utils/serializers.js';

export const postsRouter = Router();

const ALLOWED_REACTIONS = new Set(['like', 'celebrate', 'helpful', 'inspiring']);

export const POST_INCLUDE = {
  author: { include: { profile: true } },
  hobby: true,
  community: true,
  media: { orderBy: { sortOrder: 'asc' as const } },
  reactions: { select: { userId: true, reactionType: true } },
  comments: { select: { isRemoved: true } },
  savedPosts: { select: { userId: true } },
};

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

export async function canViewPost(
  post: {
    authorId: number;
    communityId: number | null;
    visibility: string;
    isRemoved: boolean;
    author?: { profile?: { profileVisibility?: string | null } | null } | null;
  },
  currentUserId: number | null,
): Promise<boolean> {
  if (post.isRemoved) return false;
  if (await isBlockedBetween(currentUserId, post.authorId)) return false;
  if (currentUserId !== null && currentUserId === post.authorId) return true;

  const authorVisibility =
    post.author?.profile?.profileVisibility ??
    (
      await prisma.userProfile.findUnique({
        where: { userId: post.authorId },
        select: { profileVisibility: true },
      })
    )?.profileVisibility ??
    'public';

  if (authorVisibility === 'private') return false;
  if (authorVisibility === 'followers') {
    if (currentUserId === null) return false;
    const follow = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId: currentUserId, followingId: post.authorId },
      },
    });
    if (!follow) return false;
  }

  if (post.visibility === 'public') return true;
  if (currentUserId === null) return false;

  if (post.visibility === 'followers') {
    const follow = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId: currentUserId, followingId: post.authorId },
      },
    });
    return Boolean(follow);
  }
  if (post.visibility === 'community' && post.communityId !== null) {
    const member = await prisma.communityMember.findUnique({
      where: {
        communityId_userId: { communityId: post.communityId, userId: currentUserId },
      },
    });
    return Boolean(member);
  }
  return false;
}

postsRouter.get('/posts', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const communitySlug = String(req.query.community || '').trim();
    const postType = String(req.query.post_type || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const perPage = Math.min(Math.max(1, Number(req.query.per_page || 15)), 50);

    let communityId: number | undefined;
    if (communitySlug) {
      const comm = await prisma.community.findUnique({ where: { slug: communitySlug } });
      if (!comm) {
        return ok(res, [], 200, { page, per_page: perPage, total: 0, pages: 0, has_next: false });
      }
      communityId = comm.id;
    }

    let blockedIds: number[] = [];
    if (currentUserId !== null) {
      const blocks = await prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
        select: { blockerId: true, blockedId: true },
      });
      blockedIds = blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId));
    }

    const where = {
      isRemoved: false,
      visibility: 'public',
      ...(communityId !== undefined ? { communityId } : {}),
      ...(postType ? { postType } : {}),
      ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
      author: {
        is: {
          isActive: true,
          isSuspended: false,
          NOT: { profile: { is: { profileVisibility: { in: ['private', 'followers'] } } } },
        },
      },
    };

    const [total, posts] = await Promise.all([
      prisma.post.count({ where }),
      prisma.post.findMany({
        where,
        include: POST_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const pages = Math.ceil(total / perPage);
    return ok(
      res,
      posts.map((p) => serializePost(p, currentUserId)),
      200,
      { page, per_page: perPage, total, pages, has_next: page < pages },
    );
  } catch (err) {
    return next(err);
  }
});

postsRouter.post('/posts', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = req.body ?? {};
    const content = typeof body.body === 'string' ? body.body.trim() : '';
    if (!content) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Post body is required.');
    }

    const visibility = ['public', 'followers', 'community', 'private'].includes(body.visibility)
      ? String(body.visibility)
      : 'public';
    const postType = ['post', 'discussion', 'progress'].includes(body.post_type)
      ? String(body.post_type)
      : 'post';

    const post = await prisma.post.create({
      data: {
        authorId: req.user!.id,
        hobbyId: body.hobby_id ? Number(body.hobby_id) : null,
        communityId: body.community_id ? Number(body.community_id) : null,
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 200) : null,
        body: content,
        postType,
        visibility,
        tags: Array.isArray(body.tags) ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean) : [],
      },
      include: POST_INCLUDE,
    });

    return created(res, serializePost(post, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

postsRouter.get('/posts/:postId', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId }, include: POST_INCLUDE })
      : null;

    if (!post || !(await canViewPost(post, currentUserId))) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }

    return ok(res, serializePost(post, currentUserId));
  } catch (err) {
    return next(err);
  }
});

postsRouter.put('/posts/:postId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;
    if (!post || post.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }
    if (post.authorId !== req.user!.id) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot edit this post.', 403);
    }

    const body = req.body ?? {};
    const updated = await prisma.post.update({
      where: { id: post.id },
      data: {
        ...('title' in body
          ? {
              title:
                typeof body.title === 'string' && body.title.trim()
                  ? body.title.trim().slice(0, 200)
                  : null,
            }
          : {}),
        ...(typeof body.body === 'string' && body.body.trim()
          ? { body: body.body.trim() }
          : {}),
        ...(['public', 'followers', 'community', 'private'].includes(body.visibility)
          ? { visibility: String(body.visibility) }
          : {}),
        ...(Array.isArray(body.tags)
          ? { tags: body.tags.map((t: unknown) => String(t).trim()).filter(Boolean) }
          : {}),
      },
      include: POST_INCLUDE,
    });
    return ok(res, serializePost(updated, req.user!.id));
  } catch (err) {
    return next(err);
  }
});

postsRouter.delete('/posts/:postId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;
    if (!post || post.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }
    if (post.authorId !== req.user!.id && req.user!.role !== 'admin') {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this post.', 403);
    }
    const postMedia = await prisma.postMedia.findMany({
      where: { postId: post.id },
      select: { provider: true, publicId: true, mediaType: true, url: true },
    });
    await prisma.post.update({ where: { id: post.id }, data: { isRemoved: true } });
    for (const m of postMedia) {
      await deleteMediaAsset(m.provider, m.publicId, m.mediaType, m.url);
    }
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});

postsRouter.post('/posts/:postId/like', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;

    if (!post || !(await canViewPost(post, req.user!.id))) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }

    const rawType = typeof req.body?.reaction_type === 'string' ? req.body.reaction_type.trim() : 'like';
    const reactionType = ALLOWED_REACTIONS.has(rawType) ? rawType : 'like';

    const existing = await prisma.reaction.findUnique({
      where: { postId_userId: { postId: post.id, userId: req.user!.id } },
    });
    if (!existing) {
      await prisma.reaction.create({
        data: { postId: post.id, userId: req.user!.id, reactionType },
      });
      const profile = await prisma.userProfile.findUnique({ where: { userId: req.user!.id } });
      await createNotification({
        recipientId: post.authorId,
        actorId: req.user!.id,
        notificationType: 'like',
        summary: `${profile?.fullName ?? req.user!.username} liked your post.`,
        entityType: 'post',
        entityId: post.id,
      });
    }

    const likeCount = await prisma.reaction.count({ where: { postId: post.id } });
    return ok(res, { liked_by_me: true, like_count: likeCount });
  } catch (err) {
    return next(err);
  }
});

postsRouter.delete('/posts/:postId/like', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;
    if (!post || post.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }

    await prisma.reaction.deleteMany({
      where: { postId: post.id, userId: req.user!.id },
    });
    const likeCount = await prisma.reaction.count({ where: { postId: post.id } });
    return ok(res, { liked_by_me: false, like_count: likeCount });
  } catch (err) {
    return next(err);
  }
});

postsRouter.get('/posts/:postId/comments', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const currentUserId = req.user?.id ?? null;
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;

    if (!post || !(await canViewPost(post, currentUserId))) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }

    let blockedIds: number[] = [];
    if (currentUserId !== null) {
      const blocks = await prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: currentUserId }, { blockedId: currentUserId }] },
        select: { blockerId: true, blockedId: true },
      });
      blockedIds = blocks.map((b) => (b.blockerId === currentUserId ? b.blockedId : b.blockerId));
    }

    const topLevel = await prisma.comment.findMany({
      where: {
        postId: post.id,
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
      topLevel.map((c) => serializePostComment(c)),
    );
  } catch (err) {
    return next(err);
  }
});

postsRouter.post('/posts/:postId/comments', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = Number(req.params.postId);
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId } })
      : null;

    if (!post || !(await canViewPost(post, req.user!.id))) {
      return errorResponse(res, 'NOT_FOUND', 'Post not found.', 404);
    }

    const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!bodyText) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Comment cannot be empty.');
    }

    let parentId: number | null = null;
    if (req.body?.parent_id !== undefined && req.body?.parent_id !== null) {
      const parsedParent = Number(req.body.parent_id);
      const parent = Number.isInteger(parsedParent)
        ? await prisma.comment.findFirst({
            where: { id: parsedParent, postId: post.id, isRemoved: false },
          })
        : null;
      if (!parent) {
        return errorResponse(res, 'NOT_FOUND', 'Parent comment not found.', 404);
      }
      parentId = parent.id;
    }

    const comment = await prisma.comment.create({
      data: {
        postId: post.id,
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
      recipientId: post.authorId,
      actorId: req.user!.id,
      notificationType: parentId ? 'reply' : 'comment',
      summary: `${profile?.fullName ?? req.user!.username} commented on your post.`,
      entityType: 'post',
      entityId: post.id,
    });

    return created(res, serializePostComment(comment));
  } catch (err) {
    return next(err);
  }
});

postsRouter.put('/posts/comments/:commentId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const commentId = Number(req.params.commentId);
    const comment = Number.isInteger(commentId)
      ? await prisma.comment.findUnique({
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

    const updated = await prisma.comment.update({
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
    return ok(res, serializePostComment(updated));
  } catch (err) {
    return next(err);
  }
});

postsRouter.delete('/posts/comments/:commentId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const commentId = Number(req.params.commentId);
    const comment = Number.isInteger(commentId)
      ? await prisma.comment.findUnique({
          where: { id: commentId },
          include: { post: { select: { authorId: true, communityId: true } } },
        })
      : null;

    if (!comment || comment.isRemoved) {
      return errorResponse(res, 'NOT_FOUND', 'Comment not found.', 404);
    }

    let isCommMod = false;
    if (comment.post?.communityId) {
      const mod = await prisma.communityModerator.findUnique({
        where: {
          communityId_userId: { communityId: comment.post.communityId, userId: req.user!.id },
        },
      });
      isCommMod = Boolean(mod);
    }

    if (
      comment.authorId !== req.user!.id &&
      comment.post?.authorId !== req.user!.id &&
      req.user!.role !== 'admin' &&
      !isCommMod
    ) {
      return errorResponse(res, 'FORBIDDEN', 'You cannot delete this comment.', 403);
    }

    await prisma.comment.update({
      where: { id: comment.id },
      data: { isRemoved: true },
    });
    return ok(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});
