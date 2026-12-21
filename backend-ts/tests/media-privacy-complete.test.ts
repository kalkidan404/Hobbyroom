import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

const cloudinaryMocks = vi.hoisted(() => {
  process.env.STORAGE_PROVIDER = 'cloudinary';
  process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
  process.env.CLOUDINARY_API_KEY = 'demo-key';
  process.env.CLOUDINARY_API_SECRET = 'demo-secret';
  return {
    uploadStream: vi.fn(),
    destroy: vi.fn(),
    privateDownloadUrl: vi.fn(),
  };
});

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload_stream: (...args: unknown[]) => cloudinaryMocks.uploadStream(...args),
      destroy: (...args: unknown[]) => cloudinaryMocks.destroy(...args),
    },
    utils: {
      private_download_url: (...args: unknown[]) => cloudinaryMocks.privateDownloadUrl(...args),
    },
  },
}));

const mem = vi.hoisted(() => ({
  users: [] as {
    id: number;
    email: string;
    username: string;
    role: string;
    isActive: boolean;
    isSuspended: boolean;
    createdAt: Date;
    profile: {
      fullName: string;
      bio: string;
      location: string;
      avatarUrl: string | null;
      coverUrl: string | null;
      profileVisibility: string;
      allowMessagesFrom: string;
    } | null;
  }[],
  follows: [] as { followerId: number; followingId: number }[],
  blocks: [] as { blockerId: number; blockedId: number }[],
  hobbies: [] as {
    id: number;
    name: string;
    slug: string;
    description: string;
    coverUrl: string | null;
    icon: string;
    categoryId: number;
  }[],
  communities: [] as {
    id: number;
    name: string;
    slug: string;
    description: string;
    coverUrl: string | null;
    hobbyId: number;
    isPublic: boolean;
  }[],
  spaces: [] as {
    id: number;
    userId: number;
    name: string;
    slug: string;
    description: string;
    coverUrl: string | null;
    icon: string;
    startedAt: Date;
    visibility: string;
    tags: string[];
    createdAt: Date;
    updatedAt: Date;
  }[],
  projects: [] as {
    id: number;
    hobbySpaceId: number;
    userId: number;
    title: string;
    description: string;
    coverUrl: string | null;
    status: string;
    visibility: string;
    createdAt: Date;
    updatedAt: Date;
  }[],
  records: [] as {
    id: number;
    hobbySpaceId: number;
    projectId: number | null;
    userId: number;
    title: string;
    notes: string;
    recordType: string | null;
    externalLink: string | null;
    activityDate: Date;
    visibility: string;
    isRemoved: boolean;
    createdAt: Date;
    updatedAt: Date;
    media: {
      id: number;
      mediaType: string;
      url: string;
      mimeType: string;
      fileSize: number;
      sortOrder: number;
      provider: string;
      publicId: string | null;
      format: string | null;
      width: number | null;
      height: number | null;
      duration: number | null;
    }[];
    tags: string[];
  }[],
  posts: [] as {
    id: number;
    authorId: number;
    hobbyId: number;
    communityId: number | null;
    title: string | null;
    body: string;
    postType: string;
    visibility: string;
    tags: string[];
    isRemoved: boolean;
    createdAt: Date;
    updatedAt: Date;
    media: {
      id: number;
      provider: string;
      publicId: string | null;
      mediaType: string;
      url: string;
      mimeType: string;
      fileSize: number;
      sortOrder: number;
      format: string | null;
      width: number | null;
      height: number | null;
      duration: number | null;
    }[];
  }[],
  conversations: [] as {
    id: number;
    isGroup: boolean;
    title: string | null;
    createdAt: Date;
    updatedAt: Date;
    memberIds: number[];
  }[],
  messages: [] as {
    id: number;
    conversationId: number;
    senderId: number;
    content: string;
    attachmentUrl: string | null;
    isEdited: boolean;
    isDeleted: boolean;
    createdAt: Date;
    updatedAt: Date;
  }[],
  journeys: [] as {
    id: number;
    userId: number;
    hobbyId: number;
    title: string;
    description: string;
    status: string;
    visibility: string;
    startDate: Date;
    targetDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    milestones: {
      id: number;
      journeyId: number;
      title: string;
      description: string;
      isCompleted: boolean;
      completedAt: Date | null;
      evidenceUrl: string | null;
      sortOrder: number;
      createdAt: Date;
    }[];
    notes: {
      id: number;
      journeyId: number;
      milestoneId: number | null;
      content: string;
      imageUrl: string | null;
      createdAt: Date;
    }[];
  }[],
  challenges: [] as {
    id: number;
    title: string;
    slug: string;
    description: string;
    coverUrl: string | null;
    hobbyId: number;
    communityId: number | null;
    difficulty: string;
    startDate: Date | null;
    endDate: Date | null;
    createdById: number;
    createdAt: Date;
  }[],
  challengeSubmissions: [] as {
    id: number;
    challengeId: number;
    userId: number;
    notes: string;
    mediaUrl: string | null;
    createdAt: Date;
  }[],
}));

vi.mock('../src/lib/prisma.js', () => {
  const userWithProfile = (u: (typeof mem.users)[number] | undefined) =>
    u ? { ...u, profile: u.profile } : null;

  const buildPost = (p: (typeof mem.posts)[number]) => ({
    ...p,
    author: userWithProfile(mem.users.find((u) => u.id === p.authorId)),
    hobby: mem.hobbies.find((h) => h.id === p.hobbyId) ?? { id: p.hobbyId, name: 'Sketching', slug: 'sketching' },
    community: p.communityId ? mem.communities.find((c) => c.id === p.communityId) ?? null : null,
    reactions: [],
    comments: [],
    savedPosts: [],
  });

  const buildJourney = (j: (typeof mem.journeys)[number]) => ({
    ...j,
    user: userWithProfile(mem.users.find((u) => u.id === j.userId)),
    hobby: mem.hobbies.find((h) => h.id === j.hobbyId) ?? { id: j.hobbyId, name: 'Sketching', slug: 'sketching' },
    goals: [],
    _count: { milestones: j.milestones.length },
  });

  const buildRecord = (r: (typeof mem.records)[number]) => {
    const space = mem.spaces.find((s) => s.id === r.hobbySpaceId)!;
    const project = r.projectId ? mem.projects.find((p) => p.id === r.projectId) ?? null : null;
    return {
      ...r,
      owner: userWithProfile(mem.users.find((u) => u.id === r.userId)),
      hobbySpace: space,
      project,
      reactions: [],
      comments: [],
      savedRecords: [],
      tags: r.tags.map((name, idx) => ({ id: idx + 1, name, slug: name.toLowerCase() })),
    };
  };

  return {
    prisma: {
      $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
      notification: {
        create: async () => ({}),
      },
      user: {
        findUnique: async ({ where }: { where: { id?: number; username?: string } }) => {
          const u = mem.users.find((x) =>
            where.id !== undefined ? x.id === where.id : x.username === where.username,
          );
          if (!u) return null;
          return {
            ...u,
            _count: { followers: 0, following: 0, hobbySpaces: 0 },
          };
        },
        findFirst: async ({ where }: { where: { username?: string; isActive?: boolean } }) => {
          const u = mem.users.find(
            (x) =>
              (where.username ? x.username === where.username : true) &&
              (where.isActive !== undefined ? x.isActive === where.isActive : true),
          );
          return u ?? null;
        },
        findUniqueOrThrow: async ({ where }: { where: { id: number } }) => {
          const u = mem.users.find((x) => x.id === where.id)!;
          return { ...u, _count: { followers: 0, following: 0, hobbySpaces: 0 } };
        },
      },
      userProfile: {
        findUnique: async ({ where }: { where: { userId: number } }) => {
          return mem.users.find((u) => u.id === where.userId)?.profile ?? null;
        },
        upsert: async ({
          where,
          create,
          update,
        }: {
          where: { userId: number };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const u = mem.users.find((x) => x.id === where.userId)!;
          if (!u.profile) {
            u.profile = {
              fullName: String(create.fullName ?? ''),
              bio: String(create.bio ?? ''),
              location: String(create.location ?? ''),
              avatarUrl: (create.avatarUrl as string | null) ?? null,
              coverUrl: (create.coverUrl as string | null) ?? null,
              profileVisibility: String(create.profileVisibility ?? 'public'),
              allowMessagesFrom: 'everyone',
            };
          } else {
            u.profile = { ...u.profile, ...update } as NonNullable<typeof u.profile>;
          }
          return u.profile;
        },
      },
      follow: {
        findUnique: async ({
          where,
        }: {
          where: { followerId_followingId: { followerId: number; followingId: number } };
        }) => {
          return (
            mem.follows.find(
              (f) =>
                f.followerId === where.followerId_followingId.followerId &&
                f.followingId === where.followerId_followingId.followingId,
            ) ?? null
          );
        },
        findMany: async ({ where }: { where: { followerId: number } }) =>
          mem.follows.filter((f) => f.followerId === where.followerId),
        count: async ({ where }: { where: { followingId?: number; followerId?: number } }) =>
          mem.follows.filter((f) =>
            where.followingId ? f.followingId === where.followingId : f.followerId === where.followerId,
          ).length,
      },
      blockedUser: {
        findFirst: async ({ where }: { where: { OR: { blockerId: number; blockedId: number }[] } }) => {
          for (const pair of where.OR) {
            const hit = mem.blocks.find(
              (b) => b.blockerId === pair.blockerId && b.blockedId === pair.blockedId,
            );
            if (hit) return hit;
          }
          return null;
        },
        findMany: async () => [],
      },
      communityMember: {
        findUnique: async () => null,
        findMany: async () => [],
      },
      hobbySpace: {
        findUnique: async ({ where }: { where: { id: number } }) => {
          const s = mem.spaces.find((x) => x.id === where.id);
          if (!s) return null;
          return {
            ...s,
            owner: userWithProfile(mem.users.find((u) => u.id === s.userId)),
            _count: { records: 0, projects: 0 },
          };
        },
        findMany: async ({ where }: { where?: { userId?: number } }) =>
          mem.spaces
            .filter((s) => (where?.userId ? s.userId === where.userId : true))
            .map((s) => ({
              ...s,
              owner: userWithProfile(mem.users.find((u) => u.id === s.userId)),
              records: [],
              projects: [],
            })),
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const s = mem.spaces.find((x) => x.id === where.id)!;
          Object.assign(s, data);
          return s;
        },
      },
      userHobby: {
        findMany: async () => [],
      },
      hobbyRecord: {
        findUnique: async ({ where }: { where: { id: number } }) => {
          const r = mem.records.find((x) => x.id === where.id);
          return r ? buildRecord(r) : null;
        },
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const r = mem.records.find((x) => x.id === where.id)!;
          Object.assign(r, data);
          return buildRecord(r);
        },
      },
      recordMedia: {
        findMany: async ({ where }: { where: { recordId?: number } }) => {
          return mem.records
            .filter((r) => (where.recordId ? r.id === where.recordId : true))
            .flatMap((r) => r.media);
        },
      },
      post: {
        findMany: async () => mem.posts.filter((p) => !p.isRemoved).map(buildPost),
        findUnique: async ({ where }: { where: { id: number } }) => {
          const p = mem.posts.find((x) => x.id === where.id);
          return p ? buildPost(p) : null;
        },
        count: async () => 0,
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const p = mem.posts.find((x) => x.id === where.id)!;
          Object.assign(p, data);
          return buildPost(p);
        },
      },
      postMedia: {
        findMany: async ({ where }: { where: { postId: number } }) => {
          const p = mem.posts.find((x) => x.id === where.postId);
          return p ? p.media : [];
        },
      },
      conversation: {
        findUnique: async ({ where }: { where: { id: number } }) => {
          const c = mem.conversations.find((x) => x.id === where.id);
          if (!c) return null;
          return {
            ...c,
            members: c.memberIds.map((uid) => ({
              conversationId: c.id,
              userId: uid,
              user: userWithProfile(mem.users.find((u) => u.id === uid)),
            })),
            messages: mem.messages
              .filter((m) => m.conversationId === c.id)
              .map((m) => ({
                ...m,
                sender: userWithProfile(mem.users.find((u) => u.id === m.senderId)),
              })),
          };
        },
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const c = mem.conversations.find((x) => x.id === where.id)!;
          Object.assign(c, data);
          return c;
        },
      },
      conversationMember: {
        findUnique: async ({
          where,
        }: {
          where: { conversationId_userId: { conversationId: number; userId: number } };
        }) => {
          const c = mem.conversations.find((x) => x.id === where.conversationId_userId.conversationId);
          if (!c || !c.memberIds.includes(where.conversationId_userId.userId)) return null;
          return {
            conversationId: c.id,
            userId: where.conversationId_userId.userId,
            conversation: {
              ...c,
              members: c.memberIds.map((uid) => ({
                conversationId: c.id,
                userId: uid,
                user: userWithProfile(mem.users.find((u) => u.id === uid)),
              })),
              messages: mem.messages
                .filter((m) => m.conversationId === c.id)
                .map((m) => ({
                  ...m,
                  sender: userWithProfile(mem.users.find((u) => u.id === m.senderId)),
                })),
            },
          };
        },
        update: async () => ({}),
        findFirst: async ({ where }: { where: { conversationId: number; userId: { not: number } } }) => {
          const c = mem.conversations.find((x) => x.id === where.conversationId);
          const otherId = c?.memberIds.find((id) => id !== where.userId.not);
          return otherId ? { conversationId: where.conversationId, userId: otherId } : null;
        },
      },
      message: {
        findMany: async ({ where }: { where: { conversationId: number } }) =>
          mem.messages
            .filter((m) => m.conversationId === where.conversationId)
            .map((m) => ({
              ...m,
              sender: userWithProfile(mem.users.find((u) => u.id === m.senderId)),
            })),
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const m = {
            id: mem.messages.length + 1,
            conversationId: Number(data.conversationId),
            senderId: Number(data.senderId),
            content: String(data.content),
            attachmentUrl: (data.attachmentUrl as string | null) ?? null,
            isEdited: false,
            isDeleted: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mem.messages.push(m);
          return {
            ...m,
            sender: userWithProfile(mem.users.find((u) => u.id === m.senderId)),
          };
        },
      },
      learningJourney: {
        findUnique: async ({ where }: { where: { id: number } }) => {
          const j = mem.journeys.find((x) => x.id === where.id);
          return j ? buildJourney(j) : null;
        },
        findMany: async () => [],
        findUniqueOrThrow: async ({ where }: { where: { id: number } }) => {
          const j = mem.journeys.find((x) => x.id === where.id)!;
          return buildJourney(j);
        },
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const j = mem.journeys.find((x) => x.id === where.id)!;
          Object.assign(j, data);
          return buildJourney(j);
        },
      },
      milestone: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const j = mem.journeys.find((x) => x.id === Number(data.journeyId))!;
          const m = {
            id: 500 + j.milestones.length + 1,
            journeyId: j.id,
            title: String(data.title),
            description: String(data.description ?? ''),
            isCompleted: false,
            completedAt: null,
            evidenceUrl: (data.evidenceUrl as string | null) ?? null,
            sortOrder: Number(data.sortOrder ?? 0),
            createdAt: new Date(),
          };
          j.milestones.push(m);
          return m;
        },
        findMany: async ({ where }: { where: { journeyId: number } }) => {
          return mem.journeys.find((x) => x.id === where.journeyId)?.milestones ?? [];
        },
      },
      learningNote: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const j = mem.journeys.find((x) => x.id === Number(data.journeyId))!;
          const n = {
            id: 600 + j.notes.length + 1,
            journeyId: j.id,
            milestoneId: (data.milestoneId as number | null) ?? null,
            content: String(data.content),
            imageUrl: (data.imageUrl as string | null) ?? null,
            createdAt: new Date(),
          };
          j.notes.push(n);
          return n;
        },
      },
      challenge: {
        findUnique: async ({ where }: { where: { slug?: string; id?: number } }) => {
          const c = mem.challenges.find((x) =>
            where.slug ? x.slug === where.slug : x.id === where.id,
          );
          if (!c) return null;
          return {
            ...c,
            hobby: mem.hobbies.find((h) => h.id === c.hobbyId)!,
            community: c.communityId ? mem.communities.find((cm) => cm.id === c.communityId) ?? null : null,
            participants: [],
            savedChallenges: [],
            submissions: mem.challengeSubmissions
              .filter((s) => s.challengeId === c.id)
              .map((s) => ({
                ...s,
                user: userWithProfile(mem.users.find((u) => u.id === s.userId)),
              })),
          };
        },
      },
      challengeParticipant: {
        upsert: async () => ({}),
      },
      challengeSubmission: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const sub = {
            id: mem.challengeSubmissions.length + 1,
            challengeId: Number(data.challengeId),
            userId: Number(data.userId),
            notes: String(data.notes),
            mediaUrl: (data.mediaUrl as string | null) ?? null,
            createdAt: new Date(),
          };
          mem.challengeSubmissions.push(sub);
          return sub;
        },
      },
    },
  };
});

import { createApp } from '../src/app.js';
import {
  deleteMediaAsset,
  normalizeStoredCloudinaryUrl,
  saveUploadedFile,
  signCoverUrlIfNeeded,
} from '../src/services/storage.js';

const app = createApp();

function authHeader(userId: number, _username?: string) {
  const token = signAccessToken(userId);
  return { Authorization: `Bearer ${token}` };
}

describe('Complete media privacy and authorization', () => {
  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    process.env.CLOUDINARY_API_KEY = 'demo-key';
    process.env.CLOUDINARY_API_SECRET = 'demo-secret';

    cloudinaryMocks.uploadStream.mockReset();
    cloudinaryMocks.destroy.mockReset();
    cloudinaryMocks.privateDownloadUrl.mockReset();
    cloudinaryMocks.privateDownloadUrl.mockImplementation(
      (publicId: string, format: string, opts: { expires_at: number; type: string }) =>
        `https://api.cloudinary.com/v1_1/demo-cloud/image/download?public_id=${encodeURIComponent(publicId)}&format=${encodeURIComponent(format)}&type=${opts.type}&expires_at=${opts.expires_at}&signature=sig`,
    );

    const now = new Date('2026-06-01T12:00:00.000Z');
    mem.users = [
      {
        id: 1,
        email: 'owner@example.com',
        username: 'owner',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: now,
        profile: {
          fullName: 'Owner',
          bio: '',
          location: '',
          avatarUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/profiles/owner-avatar.jpg',
          coverUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/profiles/owner-cover.jpg',
          profileVisibility: 'private',
          allowMessagesFrom: 'everyone',
        },
      },
      {
        id: 2,
        email: 'follower@example.com',
        username: 'follower',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: now,
        profile: {
          fullName: 'Follower',
          bio: '',
          location: '',
          avatarUrl: null,
          coverUrl: null,
          profileVisibility: 'followers',
          allowMessagesFrom: 'everyone',
        },
      },
      {
        id: 3,
        email: 'stranger@example.com',
        username: 'stranger',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: now,
        profile: {
          fullName: 'Stranger',
          bio: '',
          location: '',
          avatarUrl: null,
          coverUrl: null,
          profileVisibility: 'public',
          allowMessagesFrom: 'everyone',
        },
      },
    ];
    mem.follows = [{ followerId: 3, followingId: 2 }]; // stranger follows user 2, NOT user 1
    mem.blocks = [];
    mem.hobbies = [
      {
        id: 1,
        name: 'Sketching',
        slug: 'sketching',
        description: 'Drawing',
        coverUrl: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/hobbyroom/catalog/sketching.jpg',
        icon: 'pen',
        categoryId: 1,
      },
    ];
    mem.communities = [
      {
        id: 1,
        name: 'Sketch Club',
        slug: 'sketch-club',
        description: 'Public club',
        coverUrl: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/hobbyroom/communities/club.jpg',
        hobbyId: 1,
        isPublic: true,
      },
    ];
    mem.spaces = [
      {
        id: 10,
        userId: 1,
        name: 'Private Sketchbook',
        slug: 'private-sketchbook',
        description: 'Private space',
        coverUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/hobby-spaces/space-10.jpg',
        icon: 'book',
        startedAt: now,
        visibility: 'private',
        tags: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 11,
        userId: 1,
        name: 'Public Sketchbook',
        slug: 'public-sketchbook',
        description: 'Public space',
        coverUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/hobby-spaces/space-11.jpg',
        icon: 'book',
        startedAt: now,
        visibility: 'public',
        tags: [],
        createdAt: now,
        updatedAt: now,
      },
    ];
    mem.projects = [
      {
        id: 20,
        hobbySpaceId: 11,
        userId: 1,
        title: 'Secret Project',
        description: 'Private project inside public space',
        coverUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/projects/proj-20.jpg',
        status: 'active',
        visibility: 'private',
        createdAt: now,
        updatedAt: now,
      },
    ];
    mem.records = [
      {
        id: 30,
        hobbySpaceId: 10,
        projectId: null,
        userId: 1,
        title: 'In private space',
        notes: 'Secret',
        recordType: 'practice',
        externalLink: null,
        activityDate: now,
        visibility: 'public', // marked public, but parent space 10 is private!
        isRemoved: false,
        createdAt: now,
        updatedAt: now,
        media: [
          {
            id: 1,
            mediaType: 'image',
            url: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/rec-30.jpg',
            mimeType: 'image/jpeg',
            fileSize: 1024,
            sortOrder: 0,
            provider: 'cloudinary',
            publicId: 'hobbyroom/records/rec-30',
            format: 'jpg',
            width: 800,
            height: 600,
            duration: null,
          },
        ],
        tags: [],
      },
      {
        id: 31,
        hobbySpaceId: 11,
        projectId: 20,
        userId: 1,
        title: 'In private project',
        notes: 'Secret project note',
        recordType: 'practice',
        externalLink: null,
        activityDate: now,
        visibility: 'public', // marked public, but project 20 is private!
        isRemoved: false,
        createdAt: now,
        updatedAt: now,
        media: [
          {
            id: 2,
            mediaType: 'image',
            url: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/rec-31.jpg',
            mimeType: 'image/jpeg',
            fileSize: 1024,
            sortOrder: 0,
            provider: 'cloudinary',
            publicId: 'hobbyroom/records/rec-31',
            format: 'jpg',
            width: 800,
            height: 600,
            duration: null,
          },
        ],
        tags: [],
      },
    ];
    mem.posts = [
      {
        id: 40,
        authorId: 1,
        hobbyId: 1,
        communityId: null,
        title: 'Private Owner Post',
        body: 'Hidden post',
        postType: 'progress',
        visibility: 'private',
        tags: [],
        isRemoved: false,
        createdAt: now,
        updatedAt: now,
        media: [
          {
            id: 10,
            provider: 'cloudinary',
            publicId: 'hobbyroom/records/post-40',
            mediaType: 'image',
            url: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/post-40.jpg',
            mimeType: 'image/jpeg',
            fileSize: 1000,
            sortOrder: 0,
            format: 'jpg',
            width: 400,
            height: 400,
            duration: null,
          },
        ],
      },
      {
        id: 41,
        authorId: 2,
        hobbyId: 1,
        communityId: null,
        title: 'Follower Profile Post',
        body: 'Only followers of user 2',
        postType: 'progress',
        visibility: 'public', // post is public, but author 2 has profileVisibility: 'followers'!
        tags: [],
        isRemoved: false,
        createdAt: now,
        updatedAt: now,
        media: [
          {
            id: 11,
            provider: 'cloudinary',
            publicId: 'hobbyroom/records/post-41',
            mediaType: 'image',
            url: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/post-41.jpg',
            mimeType: 'image/jpeg',
            fileSize: 1000,
            sortOrder: 0,
            format: 'jpg',
            width: 400,
            height: 400,
            duration: null,
          },
        ],
      },
    ];
    mem.conversations = [
      {
        id: 50,
        isGroup: false,
        title: null,
        createdAt: now,
        updatedAt: now,
        memberIds: [1, 2],
      },
    ];
    mem.messages = [
      {
        id: 500,
        conversationId: 50,
        senderId: 1,
        content: 'Check this WIP',
        attachmentUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/msg-500.jpg',
        isEdited: false,
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      },
    ];
    mem.journeys = [
      {
        id: 60,
        userId: 1,
        hobbyId: 1,
        title: 'Private Journey',
        description: 'Hidden',
        status: 'active',
        visibility: 'private',
        startDate: now,
        targetDate: null,
        createdAt: now,
        updatedAt: now,
        milestones: [
          {
            id: 601,
            journeyId: 60,
            title: 'M1',
            description: '',
            isCompleted: false,
            completedAt: null,
            evidenceUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/ms-601.jpg',
            sortOrder: 0,
            createdAt: now,
          },
        ],
        notes: [
          {
            id: 602,
            journeyId: 60,
            milestoneId: 601,
            content: 'Private note',
            imageUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/note-602.jpg',
            createdAt: now,
          },
        ],
      },
      {
        id: 61,
        userId: 2,
        hobbyId: 1,
        title: 'Followers Profile Journey',
        description: 'Public journey on followers profile',
        status: 'active',
        visibility: 'public',
        startDate: now,
        targetDate: null,
        createdAt: now,
        updatedAt: now,
        milestones: [],
        notes: [],
      },
    ];
    mem.challenges = [
      {
        id: 70,
        title: '30 Day Sketch',
        slug: '30-day-sketch',
        description: 'Draw daily',
        coverUrl: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/hobbyroom/catalog/challenge-70.jpg',
        hobbyId: 1,
        communityId: null,
        difficulty: 'beginner',
        howItWorks: [],
        isFeatured: false,
        startDate: new Date('2026-06-01T00:00:00.000Z'),
        endDate: new Date('2026-06-30T00:00:00.000Z'),
        createdById: 2,
        createdAt: now,
      } as (typeof mem.challenges)[number],
    ];
    mem.challengeSubmissions = [
      {
        id: 701,
        challengeId: 70,
        userId: 1, // private profile!
        notes: 'Owner private submission',
        mediaUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/sub-701.jpg',
        createdAt: now,
      },
      {
        id: 702,
        challengeId: 70,
        userId: 2, // followers-only profile!
        notes: 'Follower-only submission',
        mediaUrl: 'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/sub-702.jpg',
        createdAt: now,
      },
    ];
  });

  it('16. Direct Cloudinary URL access & authenticated upload/delete: profiles & records upload as authenticated, communities upload as public', async () => {
    cloudinaryMocks.uploadStream.mockImplementation((opts: { type: string }, cb: Function) => {
      cb(null, {
        secure_url: `https://res.cloudinary.com/demo-cloud/image/${opts.type}/v1/hobbyroom/profiles/test.jpg`,
        public_id: 'hobbyroom/profiles/test',
        resource_type: 'image',
        format: 'jpg',
        width: 100,
        height: 100,
      });
      return { end: vi.fn() };
    });

    const pngBuffer = await sharp({
      create: { width: 1, height: 1, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();

    const profileUpload = await saveUploadedFile({
      buffer: pngBuffer,
      originalname: 'avatar.png',
      mimetype: 'image/png',
      folder: 'profiles',
    });
    expect(cloudinaryMocks.uploadStream).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'authenticated' }),
      expect.any(Function),
    );
    expect(profileUpload.url).toContain('/image/authenticated/');

    cloudinaryMocks.uploadStream.mockClear();
    const communityUpload = await saveUploadedFile({
      buffer: pngBuffer,
      originalname: 'club.png',
      mimetype: 'image/png',
      folder: 'communities',
    });
    expect(cloudinaryMocks.uploadStream).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'upload' }),
      expect.any(Function),
    );
    expect(communityUpload.url).toContain('/image/upload/');

    await deleteMediaAsset(
      'cloudinary',
      'hobbyroom/records/rec-30',
      'image',
      'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/rec-30.jpg',
    );
    expect(cloudinaryMocks.destroy).toHaveBeenCalledWith('hobbyroom/records/rec-30', {
      resource_type: 'image',
      type: 'authenticated',
    });
  });

  it('1, 2, 3, 6, 7, 14. Private Hobby Space & Project records block unauthenticated & other users, allow owner with signed URLs, and reflect public->private visibility changes', async () => {
    // Unauthenticated & non-owner blocked from private space record even if record.visibility is public
    const unauthSpaceRec = await request(app).get('/api/v1/records/30');
    expect([403, 404]).toContain(unauthSpaceRec.status);

    const strangerProjRec = await request(app)
      .get('/api/v1/records/31')
      .set(authHeader(3, 'stranger'));
    expect([403, 404]).toContain(strangerProjRec.status);

    // Owner gets signed URL
    const ownerRec = await request(app).get('/api/v1/records/30').set(authHeader(1, 'owner'));
    expect(ownerRec.status).toBe(200);
    expect(ownerRec.body.data.media[0].url).toContain('/image/download?');
    expect(ownerRec.body.data.media[0].url).toContain('type=authenticated');

    // Public-to-private visibility change on space 11 blocks stranger immediately
    mem.spaces[1].visibility = 'private';
    const afterToggle = await request(app)
      .get('/api/v1/spaces/11')
      .set(authHeader(3, 'stranger'));
    expect(afterToggle.status).toBe(403);

    // Deleting record passes authenticated URL to Cloudinary destroy
    const delRes = await request(app).delete('/api/v1/records/30').set(authHeader(1, 'owner'));
    expect(delRes.status).toBe(200);
    expect(cloudinaryMocks.destroy).toHaveBeenCalledWith('hobbyroom/records/rec-30', {
      resource_type: 'image',
      type: 'authenticated',
    });
  });

  it('4, 5, 9. Post attachments respect post visibility and author profileVisibility, sign URLs, and pass authenticated type on delete', async () => {
    // Unauthenticated & stranger blocked from private post 40
    expect((await request(app).get('/api/v1/posts/40')).status).toBe(404);
    expect((await request(app).get('/api/v1/posts/40').set(authHeader(3, 'stranger'))).status).toBe(404);

    // Owner sees post 40 with signed URL
    const ownerPost = await request(app).get('/api/v1/posts/40').set(authHeader(1, 'owner'));
    expect(ownerPost.status).toBe(200);
    expect(ownerPost.body.data.media[0].url).toContain('/image/download?');

    // Post 41 is visibility:'public' on a 'followers' profile:
    // - Unauthenticated cannot see it
    expect((await request(app).get('/api/v1/posts/41')).status).toBe(404);
    // - Stranger (who follows user 2) CAN see it with signed URL
    const followerPost = await request(app).get('/api/v1/posts/41').set(authHeader(3, 'stranger'));
    expect(followerPost.status).toBe(200);
    expect(followerPost.body.data.media[0].url).toContain('/image/download?');

    // Delete post 40 passes authenticated URL to destroy
    const delPost = await request(app).delete('/api/v1/posts/40').set(authHeader(1, 'owner'));
    expect(delPost.status).toBe(200);
    expect(cloudinaryMocks.destroy).toHaveBeenCalledWith('hobbyroom/records/post-40', {
      resource_type: 'image',
      type: 'authenticated',
    });
  });

  it('8. Private message attachments require conversation participation and normalize/sign URLs', async () => {
    // Non-participant (user 3) cannot read conversation 50 or send to it
    expect((await request(app).get('/api/v1/inbox/conversations/50').set(authHeader(3, 'stranger'))).status).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/inbox/conversations/50/messages')
          .set(authHeader(3, 'stranger'))
          .send({ content: 'hi' })
      ).status,
    ).toBe(403);

    // Participant (user 2) receives signed attachment_url
    const convRes = await request(app).get('/api/v1/inbox/conversations/50/messages').set(authHeader(2, 'follower'));
    expect(convRes.status).toBe(200);
    expect(convRes.body.data[0].attachment_url).toContain('/image/download?');

    // Sending a message with an already-signed URL normalizes it in DB and returns fresh signed URL
    const sendRes = await request(app)
      .post('/api/v1/inbox/conversations/50/messages')
      .set(authHeader(1, 'owner'))
      .send({
        body: 'New attachment',
        attachment_url:
          'https://api.cloudinary.com/v1_1/demo-cloud/image/download?public_id=hobbyroom%2Frecords%2Fmsg-501&format=jpg&type=authenticated&expires_at=9999999999&signature=old',
      });
    expect(sendRes.status).toBe(201);
    expect(mem.messages[1].attachmentUrl).toBe(
      'https://res.cloudinary.com/demo-cloud/image/authenticated/hobbyroom/records/msg-501.jpg',
    );
    expect(sendRes.body.data.attachment_url).toContain('/image/download?');
  });

  it('10. Learning journey milestones & notes enforce journey + profile visibility and normalize/sign URLs', async () => {
    expect((await request(app).get('/api/v1/journeys/60')).status).toBe(403);
    expect((await request(app).get('/api/v1/journeys/60').set(authHeader(3, 'stranger'))).status).toBe(403);

    // Journey 61 is public on a followers-only profile: unauthenticated denied, follower (user 3) allowed
    expect((await request(app).get('/api/v1/journeys/61')).status).toBe(403);
    expect((await request(app).get('/api/v1/journeys/61').set(authHeader(3, 'stranger'))).status).toBe(200);

    // Owner sees signed evidence_url and image_url
    const ownerJourney = await request(app).get('/api/v1/journeys/60').set(authHeader(1, 'owner'));
    expect(ownerJourney.status).toBe(200);
    expect(ownerJourney.body.data.milestones[0].evidence_url).toContain('/image/download?');
    expect(ownerJourney.body.data.notes[0].image_url).toContain('/image/download?');

    // Adding milestone/note normalizes signed URL before storing
    const msRes = await request(app)
      .post('/api/v1/journeys/60/milestones')
      .set(authHeader(1, 'owner'))
      .send({
        title: 'M2',
        evidence_url:
          'https://api.cloudinary.com/v1_1/demo-cloud/image/download?public_id=hobbyroom%2Frecords%2Fms-603&format=png&type=authenticated&expires_at=9999999999&signature=old',
      });
    expect(msRes.status).toBe(201);
    expect(mem.journeys[0].milestones[1].evidenceUrl).toBe(
      'https://res.cloudinary.com/demo-cloud/image/authenticated/hobbyroom/records/ms-603.png',
    );
  });

  it('11. Private profile images are normalized on update, signed for owner, and hidden from unauthorized viewers', async () => {
    const putRes = await request(app)
      .put('/api/v1/users/me/profile')
      .set(authHeader(1, 'owner'))
      .send({
        avatar_url:
          'https://api.cloudinary.com/v1_1/demo-cloud/image/download?public_id=hobbyroom%2Fprofiles%2Fnew-av&format=jpg&type=authenticated&expires_at=9999999999&signature=old',
      });
    expect(putRes.status).toBe(200);
    expect(mem.users[0].profile?.avatarUrl).toBe(
      'https://res.cloudinary.com/demo-cloud/image/authenticated/hobbyroom/profiles/new-av.jpg',
    );
    expect(putRes.body.data.avatar_url).toContain('/image/download?');

    // Private profile access by stranger is denied with 403
    const profileRes = await request(app).get('/api/v1/users/owner').set(authHeader(3, 'stranger'));
    expect(profileRes.status).toBe(403);
  });

  it('12 & 13. Challenge submissions enforce profileVisibility and sign media_url, while public catalog coverUrl stays public', async () => {
    // Unauthenticated viewer: sees challenge public coverUrl as /upload/, sees NEITHER private (user 1) NOR followers-only (user 2) submission
    const unauthCh = await request(app).get('/api/v1/challenges/30-day-sketch');
    expect(unauthCh.status).toBe(200);
    expect(unauthCh.body.data.cover_url).toBe(
      'https://res.cloudinary.com/demo-cloud/image/upload/v1/hobbyroom/catalog/challenge-70.jpg',
    );
    expect(unauthCh.body.data.submissions).toHaveLength(0);

    // Follower (user 3): sees user 2's submission with signed media_url, still NOT user 1's private submission
    const followerCh = await request(app)
      .get('/api/v1/challenges/30-day-sketch')
      .set(authHeader(3, 'stranger'));
    expect(followerCh.status).toBe(200);
    expect(followerCh.body.data.submissions).toHaveLength(1);
    expect(followerCh.body.data.submissions[0].user.username).toBe('follower');
    expect(followerCh.body.data.submissions[0].media_url).toContain('/image/download?');
  });

  it('15. Signed URLs use short expiration TTL and expired signed URLs are stripped by normalization', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const signed = signCoverUrlIfNeeded(
      'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/hobbyroom/records/exp.jpg',
      120,
    )!;
    const parsed = new URL(signed);
    const exp = Number(parsed.searchParams.get('expires_at'));
    expect(exp).toBeGreaterThanOrEqual(nowSec + 115);
    expect(exp).toBeLessThanOrEqual(nowSec + 125);

    const normalized = normalizeStoredCloudinaryUrl(
      'https://api.cloudinary.com/v1_1/demo-cloud/image/download?public_id=hobbyroom%2Frecords%2Fexp&format=jpg&type=authenticated&expires_at=1000&signature=expired',
    );
    expect(normalized).toBe(
      'https://res.cloudinary.com/demo-cloud/image/authenticated/hobbyroom/records/exp.jpg',
    );
  });
});
