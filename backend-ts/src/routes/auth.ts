import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config/env.js';
import { signAccessToken, signRefreshToken, verifyToken } from '../lib/jwt.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { created, errorResponse, ok } from '../utils/responses.js';
import { serializeCommunity, serializeHobby } from '../utils/serializers.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  skip: () => config.isTest,
});

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-zA-Z0-9_]{3,30}$/,
      'Username must be 3-30 characters using letters, numbers, or underscores.',
    ),
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().optional(),
  identifier: z.string().trim().toLowerCase().optional(),
  password: z.string().default(''),
});

async function serializeMe(userId: number) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      profile: true,
      userHobbies: {
        include: {
          hobby: {
            include: {
              category: true,
              _count: { select: { communities: true, userHobbies: true } },
            },
          },
        },
      },
      communityMemberships: {
        include: {
          community: {
            include: {
              hobby: { include: { category: true } },
              members: { select: { userId: true } },
            },
          },
        },
      },
    },
  });

  return {
    id: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
    onboarding_completed: user.onboardingCompleted,
    full_name: user.profile?.fullName ?? user.username,
    bio: user.profile?.bio ?? '',
    location: user.profile?.location ?? '',
    avatar_url: user.profile?.avatarUrl ?? null,
    cover_url: user.profile?.coverUrl ?? null,
    profile_visibility: user.profile?.profileVisibility ?? 'public',
    allow_messages_from: user.profile?.allowMessagesFrom ?? 'everyone',
    hobbies: user.userHobbies.map((uh) => serializeHobby(uh.hobby)),
    communities: user.communityMemberships.map((cm) =>
      serializeCommunity(cm.community, user.id),
    ),
    created_at: user.createdAt.toISOString(),
  };
}

authRouter.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.parse(req.body ?? {});

    const existingEmail = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (existingEmail) {
      return errorResponse(res, 'CONFLICT', 'An account with this email already exists.', 409);
    }

    const existingUsername = await prisma.user.findUnique({
      where: { username: parsed.username },
    });
    if (existingUsername) {
      return errorResponse(res, 'CONFLICT', 'This username is already taken.', 409);
    }

    const passwordHash = await hashPassword(parsed.password);
    const user = await prisma.user.create({
      data: {
        email: parsed.email,
        username: parsed.username,
        passwordHash,
        role: 'user',
        onboardingCompleted: false,
        profile: {
          create: {
            fullName: parsed.full_name,
          },
        },
      },
    });

    const accessToken = signAccessToken(user.id);
    const refreshToken = signRefreshToken(user.id);
    const me = await serializeMe(user.id);

    return created(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: me,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body ?? {});
    const identifier = (parsed.email || parsed.identifier || '').trim().toLowerCase();
    if (!identifier || !parsed.password) {
      return errorResponse(res, 'INVALID_CREDENTIALS', 'Invalid email/username or password.', 401);
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });

    if (!user || !(await verifyPassword(parsed.password, user.passwordHash))) {
      return errorResponse(res, 'INVALID_CREDENTIALS', 'Invalid email/username or password.', 401);
    }
    if (user.isSuspended) {
      return errorResponse(res, 'ACCOUNT_SUSPENDED', 'This account has been suspended.', 403);
    }

    const accessToken = signAccessToken(user.id);
    const refreshToken = signRefreshToken(user.id);
    const me = await serializeMe(user.id);

    return ok(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: me,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/refresh', async (req, res) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return errorResponse(res, 'UNAUTHORIZED', 'Authentication required.', 401);
  }

  try {
    const payload = verifyToken(token);
    if (payload.type !== 'refresh' || !payload.sub) {
      return errorResponse(res, 'UNAUTHORIZED', 'Invalid refresh token.', 401);
    }
    const user = await prisma.user.findUnique({ where: { id: Number(payload.sub) } });
    if (!user || !user.isActive || user.isSuspended) {
      return errorResponse(res, 'UNAUTHORIZED', 'Session is no longer valid.', 401);
    }
    return ok(res, { access_token: signAccessToken(user.id) });
  } catch {
    return errorResponse(res, 'UNAUTHORIZED', 'Invalid or expired refresh token.', 401);
  }
});

authRouter.post('/logout', (_req, res) => {
  return ok(res, { logged_out: true });
});

authRouter.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (email) {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            resetToken: crypto.randomBytes(24).toString('base64url'),
            resetTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          },
        });
      }
    }
    return ok(res, {
      message: 'If an account exists for that email, a password reset link has been prepared.',
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.password || '');
    if (newPassword.length < 8) {
      return errorResponse(res, 'VALIDATION_ERROR', 'Password must be at least 8 characters.');
    }
    if (!token) {
      return errorResponse(res, 'INVALID_TOKEN', 'Reset token is invalid or expired.');
    }

    const user = await prisma.user.findFirst({ where: { resetToken: token } });
    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < new Date()) {
      return errorResponse(res, 'INVALID_TOKEN', 'Reset token is invalid or expired.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hashPassword(newPassword),
        resetToken: null,
        resetTokenExpiresAt: null,
      },
    });
    return ok(res, { message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const me = await serializeMe(req.user!.id);
    return ok(res, me);
  } catch (err) {
    return next(err);
  }
});

const onboardingSchema = z.object({
  hobby_ids: z.array(z.number().int()).optional().default([]),
  community_ids: z.array(z.number().int()).optional().default([]),
  follow_usernames: z.array(z.string()).optional().default([]),
  bio: z.string().optional(),
  location: z.string().optional(),
  avatar_url: z.string().nullable().optional(),
});

authRouter.post('/onboarding', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const data = onboardingSchema.parse(req.body ?? {});

    const profileUpdate: { bio?: string; location?: string; avatarUrl?: string | null } = {};
    if (data.bio !== undefined) profileUpdate.bio = data.bio.trim();
    if (data.location !== undefined) profileUpdate.location = data.location.trim();
    if (data.avatar_url) profileUpdate.avatarUrl = data.avatar_url;

    if (Object.keys(profileUpdate).length > 0) {
      await prisma.userProfile.updateMany({
        where: { userId },
        data: profileUpdate,
      });
    }

    if (data.hobby_ids.length > 0) {
      await prisma.userHobby.deleteMany({ where: { userId } });
      const validHobbies = await prisma.hobby.findMany({
        where: { id: { in: data.hobby_ids } },
        select: { id: true },
      });
      if (validHobbies.length > 0) {
        await prisma.userHobby.createMany({
          data: validHobbies.map((h) => ({ userId, hobbyId: h.id })),
          skipDuplicates: true,
        });
      }
    }

    if (data.community_ids.length > 0) {
      const validComms = await prisma.community.findMany({
        where: { id: { in: data.community_ids } },
        select: { id: true },
      });
      if (validComms.length > 0) {
        await prisma.communityMember.createMany({
          data: validComms.map((c) => ({ communityId: c.id, userId })),
          skipDuplicates: true,
        });
      }
    }

    if (data.follow_usernames.length > 0) {
      const targets = await prisma.user.findMany({
        where: {
          username: { in: data.follow_usernames.map((u) => u.toLowerCase()) },
          id: { not: userId },
        },
        select: { id: true },
      });
      const currentProfile = await prisma.userProfile.findUnique({ where: { userId } });
      const actorName = currentProfile?.fullName ?? req.user!.username;

      for (const target of targets) {
        const existing = await prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: userId, followingId: target.id } },
        });
        if (!existing) {
          await prisma.follow.create({
            data: { followerId: userId, followingId: target.id },
          });
          await prisma.notification.create({
            data: {
              recipientId: target.id,
              actorId: userId,
              notificationType: 'follow',
              entityType: 'user',
              entityId: userId,
              summary: `${actorName} started following you.`,
            },
          });
        }
      }
    }

    await prisma.user.update({
      where: { id: userId },
      data: { onboardingCompleted: true },
    });

    const me = await serializeMe(userId);
    return ok(res, me);
  } catch (err) {
    return next(err);
  }
});
