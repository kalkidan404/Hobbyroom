import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

interface MemUser {
  id: number;
  email: string;
  username: string;
  role: string;
  isActive: boolean;
  isSuspended: boolean;
  createdAt: Date;
  profile: { fullName: string; avatarUrl: string | null; profileVisibility: string } | null;
}

interface MemSpace {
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
}

interface MemProject {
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
}

interface MemRecord {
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
  media: { id: number; mediaType: string; url: string; mimeType: string; fileSize: number; sortOrder: number; provider: string; publicId: string | null; format: string | null; width: number | null; height: number | null; duration: number | null }[];
  tags: string[];
}

const mem = {
  users: [] as MemUser[],
  follows: [] as { followerId: number; followingId: number }[],
  blocks: [] as { blockerId: number; blockedId: number }[],
  spaces: [] as MemSpace[],
  projects: [] as MemProject[],
  records: [] as MemRecord[],
};

function dUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function matchesVisibilityCond(val: string, cond: unknown): boolean {
  if (typeof cond === 'string') return val === cond;
  if (typeof cond === 'object' && cond !== null && Array.isArray((cond as { in?: string[] }).in)) {
    return (cond as { in: string[] }).in.includes(val);
  }
  return true;
}

function matchesOwnerCond(userId: number, ownerCond: Record<string, unknown>): boolean {
  const u = mem.users.find((x) => x.id === userId);
  if (!u) return false;
  const isCond = (ownerCond.is ?? ownerCond) as Record<string, unknown>;
  if (isCond.isActive !== undefined && u.isActive !== isCond.isActive) return false;
  if (isCond.isSuspended !== undefined && u.isSuspended !== isCond.isSuspended) return false;
  if (isCond.NOT && typeof isCond.NOT === 'object') {
    const notObj = isCond.NOT as { profile?: { is?: { profileVisibility?: unknown } } };
    const pvCond = notObj.profile?.is?.profileVisibility;
    if (pvCond && u.profile && matchesVisibilityCond(u.profile.profileVisibility, pvCond)) {
      return false;
    }
  }
  return true;
}

function matchesRecordWhere(r: MemRecord, where: Record<string, unknown>): boolean {
  if (!where) return true;
  if (where.isRemoved !== undefined && r.isRemoved !== where.isRemoved) return false;
  if (where.userId !== undefined) {
    if (typeof where.userId === 'number' && r.userId !== where.userId) return false;
    if (typeof where.userId === 'object' && where.userId !== null) {
      const cond = where.userId as { notIn?: number[]; in?: number[] };
      if (cond.notIn && cond.notIn.includes(r.userId)) return false;
      if (cond.in && !cond.in.includes(r.userId)) return false;
    }
  }
  if (where.hobbySpaceId !== undefined && r.hobbySpaceId !== where.hobbySpaceId) return false;
  if (where.projectId !== undefined && r.projectId !== where.projectId) return false;
  if (where.visibility !== undefined && !matchesVisibilityCond(r.visibility, where.visibility)) return false;
  if (where.hobbySpace && typeof where.hobbySpace === 'object') {
    const space = mem.spaces.find((s) => s.id === r.hobbySpaceId);
    const isCond = (where.hobbySpace as { is?: { visibility?: unknown } }).is;
    if (!space || !isCond?.visibility || !matchesVisibilityCond(space.visibility, isCond.visibility)) {
      return false;
    }
  }
  if (where.owner && typeof where.owner === 'object') {
    if (!matchesOwnerCond(r.userId, where.owner as Record<string, unknown>)) return false;
  }
  if (Array.isArray(where.AND)) {
    for (const sub of where.AND) {
      if (!matchesRecordWhere(r, sub as Record<string, unknown>)) return false;
    }
  }
  if (Array.isArray(where.OR)) {
    const okOr = where.OR.some((clause: Record<string, unknown>) => {
      if (clause.projectId === null) return r.projectId === null;
      if (clause.project && typeof clause.project === 'object') {
        if (r.projectId === null) return false;
        const proj = mem.projects.find((p) => p.id === r.projectId);
        const visCond = (clause.project as { is?: { visibility?: unknown } }).is?.visibility;
        return Boolean(proj && visCond && matchesVisibilityCond(proj.visibility, visCond));
      }
      if (clause.title && typeof clause.title === 'object') {
        const needle = String((clause.title as { contains?: string }).contains || '').toLowerCase();
        return r.title.toLowerCase().includes(needle);
      }
      if (clause.notes && typeof clause.notes === 'object') {
        const needle = String((clause.notes as { contains?: string }).contains || '').toLowerCase();
        return r.notes.toLowerCase().includes(needle);
      }
      return false;
    });
    if (!okOr) return false;
  }
  return true;
}

vi.mock('../src/lib/prisma.js', () => {
  const prismaMock = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: number } }) => {
        return mem.users.find((x) => x.id === where.id) ?? null;
      }),
      findFirst: vi.fn(async ({ where }: { where: { username?: string } }) => {
        return mem.users.find((x) => (where.username ? x.username === where.username : true)) ?? null;
      }),
    },
    follow: {
      findUnique: vi.fn(async ({ where }: { where: { followerId_followingId: { followerId: number; followingId: number } } }) => {
        const { followerId, followingId } = where.followerId_followingId;
        return mem.follows.find((f) => f.followerId === followerId && f.followingId === followingId) ?? null;
      }),
      findMany: vi.fn(async ({ where }: { where: { followerId?: number } }) => {
        return mem.follows.filter((f) => (where.followerId ? f.followerId === where.followerId : true));
      }),
      count: vi.fn(async () => 0),
    },
    blockedUser: {
      findMany: vi.fn(async () => mem.blocks),
      findFirst: vi.fn(async () => null),
    },
    hobbySpace: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        const s = mem.spaces.find((x) => x.id === where.id);
        if (!s) return null;
        return {
          ...s,
          owner: mem.users.find((u) => u.id === s.userId) ?? null,
          records: mem.records.filter((r) => r.hobbySpaceId === s.id).map((r) => ({ visibility: r.visibility, isRemoved: r.isRemoved })),
          projects: mem.projects.filter((p) => p.hobbySpaceId === s.id).map((p) => ({ visibility: p.visibility })),
        };
      }),
      findMany: vi.fn(async ({ where }: { where?: Record<string, unknown> }) => {
        return mem.spaces
          .filter((s) => {
            if (!where) return true;
            if (where.userId !== undefined && s.userId !== where.userId) return false;
            if (where.visibility !== undefined && !matchesVisibilityCond(s.visibility, where.visibility)) return false;
            if (where.owner && !matchesOwnerCond(s.userId, where.owner as Record<string, unknown>)) return false;
            return true;
          })
          .map((s) => ({
            ...s,
            owner: mem.users.find((u) => u.id === s.userId) ?? null,
            records: mem.records.filter((r) => r.hobbySpaceId === s.id).map((r) => ({ visibility: r.visibility, isRemoved: r.isRemoved })),
            projects: mem.projects.filter((p) => p.hobbySpaceId === s.id).map((p) => ({ visibility: p.visibility })),
          }));
      }),
      count: vi.fn(async ({ where }: { where?: Record<string, unknown> }) => {
        return mem.spaces.filter((s) => {
          if (!where) return true;
          if (where.visibility !== undefined && !matchesVisibilityCond(s.visibility, where.visibility)) return false;
          if (where.owner && !matchesOwnerCond(s.userId, where.owner as Record<string, unknown>)) return false;
          return true;
        }).length;
      }),
    },
    project: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        const p = mem.projects.find((x) => x.id === where.id);
        if (!p) return null;
        const space = mem.spaces.find((s) => s.id === p.hobbySpaceId)!;
        return {
          ...p,
          hobbySpace: { id: space.id, name: space.name, userId: space.userId, visibility: space.visibility },
          owner: mem.users.find((u) => u.id === p.userId) ?? null,
          records: mem.records
            .filter((r) => r.projectId === p.id && !r.isRemoved)
            .map((r) => ({
              ...r,
              hobbySpace: { id: space.id, name: space.name, userId: space.userId, visibility: space.visibility },
              project: { id: p.id, title: p.title, visibility: p.visibility },
              owner: mem.users.find((u) => u.id === r.userId) ?? null,
              recordTags: [],
              likes: [],
              comments: [],
            })),
        };
      }),
      groupBy: vi.fn(async () => []),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    },
    hobbyRecord: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        const r = mem.records.find((x) => x.id === where.id);
        if (!r) return null;
        const space = mem.spaces.find((s) => s.id === r.hobbySpaceId)!;
        const proj = r.projectId ? mem.projects.find((p) => p.id === r.projectId) ?? null : null;
        return {
          ...r,
          hobbySpace: { id: space.id, name: space.name, userId: space.userId, visibility: space.visibility },
          project: proj ? { id: proj.id, title: proj.title, visibility: proj.visibility } : null,
          owner: mem.users.find((u) => u.id === r.userId) ?? null,
          recordTags: [],
          likes: [],
          comments: [],
        };
      }),
      count: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return mem.records.filter((r) => matchesRecordWhere(r, where)).length;
      }),
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return mem.records
          .filter((r) => matchesRecordWhere(r, where))
          .map((r) => {
            const space = mem.spaces.find((s) => s.id === r.hobbySpaceId)!;
            const proj = r.projectId ? mem.projects.find((p) => p.id === r.projectId) ?? null : null;
            return {
              ...r,
              hobbySpace: { id: space.id, name: space.name, userId: space.userId, visibility: space.visibility },
              project: proj ? { id: proj.id, title: proj.title, visibility: proj.visibility } : null,
              owner: mem.users.find((u) => u.id === r.userId) ?? null,
              recordTags: [],
              likes: [],
              comments: [],
            };
          });
      }),
      aggregate: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const rows = mem.records.filter((r) => matchesRecordWhere(r, where));
        return {
          _count: { id: rows.length },
          _min: { activityDate: rows[0]?.activityDate ?? null },
          _max: { activityDate: rows[rows.length - 1]?.activityDate ?? null },
        };
      }),
      groupBy: vi.fn(async ({ by, where }: { by: string[]; where: Record<string, unknown> }) => {
        const rows = mem.records.filter((r) => matchesRecordWhere(r, where));
        if (by.includes('hobbySpaceId')) {
          return rows.map((r) => ({ activityDate: r.activityDate, hobbySpaceId: r.hobbySpaceId, _count: { id: 1 } }));
        }
        return rows.map((r) => ({ activityDate: r.activityDate, _count: { id: 1 } }));
      }),
    },
    hobby: { findMany: vi.fn(async () => []) },
    community: { findMany: vi.fn(async () => []) },
    post: { count: vi.fn(async () => 0) },
    learningJourney: { findMany: vi.fn(async () => []) },
    communityMember: { findMany: vi.fn(async () => []) },
    userHobby: { findMany: vi.fn(async () => []) },
  };
  return { prisma: prismaMock };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('Priority 1 — Strict Privacy Enforcement', () => {
  let mayaToken = '';
  let followerToken = '';
  let strangerToken = '';

  beforeEach(() => {
    mem.users = [
      {
        id: 1,
        email: 'maya@example.com',
        username: 'maya',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: dUtc('2024-01-01'),
        profile: { fullName: 'Maya Lin', avatarUrl: null, profileVisibility: 'public' },
      },
      {
        id: 2,
        email: 'follower@example.com',
        username: 'follower',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: dUtc('2024-01-01'),
        profile: { fullName: 'Sam Follower', avatarUrl: null, profileVisibility: 'public' },
      },
      {
        id: 3,
        email: 'stranger@example.com',
        username: 'stranger',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: dUtc('2024-01-01'),
        profile: { fullName: 'Alex Stranger', avatarUrl: null, profileVisibility: 'public' },
      },
    ];
    mem.follows = [{ followerId: 2, followingId: 1 }];
    mem.blocks = [];
    mem.spaces = [
      {
        id: 10,
        userId: 1,
        name: 'Public Space',
        slug: 'public-space',
        description: '',
        coverUrl: null,
        icon: 'sparkles',
        startedAt: dUtc('2025-01-01'),
        visibility: 'public',
        tags: [],
        createdAt: dUtc('2025-01-01'),
        updatedAt: dUtc('2026-01-01'),
      },
      {
        id: 11,
        userId: 1,
        name: 'Private Space',
        slug: 'private-space',
        description: 'Secret journal',
        coverUrl: null,
        icon: 'sparkles',
        startedAt: dUtc('2025-01-01'),
        visibility: 'private',
        tags: [],
        createdAt: dUtc('2025-01-01'),
        updatedAt: dUtc('2026-01-01'),
      },
    ];
    mem.projects = [
      {
        id: 101,
        hobbySpaceId: 10,
        userId: 1,
        title: 'Private Project Inside Public Space',
        description: 'Secret gift',
        coverUrl: null,
        status: 'active',
        visibility: 'private',
        createdAt: dUtc('2026-01-01'),
        updatedAt: dUtc('2026-01-01'),
      },
    ];
    mem.records = [
      // 1. Public record in Public Space (no project)
      {
        id: 1001,
        hobbySpaceId: 10,
        projectId: null,
        userId: 1,
        title: 'Public Work',
        notes: 'Visible to everyone',
        recordType: 'creation',
        externalLink: null,
        activityDate: dUtc('2026-05-01'),
        visibility: 'public',
        isRemoved: false,
        createdAt: dUtc('2026-05-01'),
        updatedAt: dUtc('2026-05-01'),
        media: [],
        tags: [],
      },
      // 2. Private record in Public Space
      {
        id: 1002,
        hobbySpaceId: 10,
        projectId: null,
        userId: 1,
        title: 'Private Note in Public Space',
        notes: 'Secret',
        recordType: 'reflection',
        externalLink: null,
        activityDate: dUtc('2026-05-02'),
        visibility: 'private',
        isRemoved: false,
        createdAt: dUtc('2026-05-02'),
        updatedAt: dUtc('2026-05-02'),
        media: [],
        tags: [],
      },
      // 3. Public record inside Private Space
      {
        id: 1003,
        hobbySpaceId: 11,
        projectId: null,
        userId: 1,
        title: 'Public Flag in Private Space',
        notes: 'Must stay hidden',
        recordType: 'practice',
        externalLink: null,
        activityDate: dUtc('2026-05-03'),
        visibility: 'public',
        isRemoved: false,
        createdAt: dUtc('2026-05-03'),
        updatedAt: dUtc('2026-05-03'),
        media: [],
        tags: [],
      },
      // 4. Public record inside Private Project (in Public Space)
      {
        id: 1004,
        hobbySpaceId: 10,
        projectId: 101,
        userId: 1,
        title: 'Public Record in Private Project',
        notes: 'Must stay hidden because project is private',
        recordType: 'creation',
        externalLink: null,
        activityDate: dUtc('2026-05-04'),
        visibility: 'public',
        isRemoved: false,
        createdAt: dUtc('2026-05-04'),
        updatedAt: dUtc('2026-05-04'),
        media: [],
        tags: [],
      },
      // 5. Followers-only record in Public Space
      {
        id: 1005,
        hobbySpaceId: 10,
        projectId: null,
        userId: 1,
        title: 'Followers Only Update',
        notes: 'Visible to followers',
        recordType: 'practice',
        externalLink: null,
        activityDate: dUtc('2026-05-05'),
        visibility: 'followers',
        isRemoved: false,
        createdAt: dUtc('2026-05-05'),
        updatedAt: dUtc('2026-05-05'),
        media: [],
        tags: [],
      },
    ];

    mayaToken = signAccessToken(1);
    followerToken = signAccessToken(2);
    strangerToken = signAccessToken(3);
  });

  it('blocks anonymous and non-owner access to private spaces, private records, public-in-private-space, and records inside private projects', async () => {
    // Private space direct URL
    expect((await request(app).get('/api/v1/spaces/11')).status).toBe(403);
    expect((await request(app).get('/api/v1/spaces/11').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/spaces/11').set('Authorization', `Bearer ${mayaToken}`)).status).toBe(200);

    // Private record in public space
    expect((await request(app).get('/api/v1/records/1002')).status).toBe(403);
    expect((await request(app).get('/api/v1/records/1002').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);

    // Public record in private space
    expect((await request(app).get('/api/v1/records/1003')).status).toBe(403);
    expect((await request(app).get('/api/v1/records/1003').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);

    // Private project & record inside private project
    expect((await request(app).get('/api/v1/projects/101')).status).toBe(403);
    expect((await request(app).get('/api/v1/records/1004')).status).toBe(403);
    expect((await request(app).get('/api/v1/records/1004').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);

    // Public feed & search exclude 1002, 1003, 1004, 1005
    const pubFeed = await request(app).get('/api/v1/records?scope=public');
    expect(pubFeed.status).toBe(200);
    expect(pubFeed.body.data.map((r: { id: number }) => r.id)).toEqual([1001]);

    // Profile activity graph for stranger excludes 1002, 1003, 1004, 1005
    const strangerAct = await request(app)
      .get('/api/v1/users/maya/activity?year=2026')
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(strangerAct.status).toBe(200);
    expect(strangerAct.body.data.total_records).toBe(1);
  });

  it('allows followers to view followers-only records while blocking non-followers', async () => {
    expect((await request(app).get('/api/v1/records/1005').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/records/1005').set('Authorization', `Bearer ${followerToken}`)).status).toBe(200);

    const followerAct = await request(app)
      .get('/api/v1/users/maya/activity?year=2026')
      .set('Authorization', `Bearer ${followerToken}`);
    expect(followerAct.status).toBe(200);
    expect(followerAct.body.data.total_records).toBe(2); // 1001 + 1005
  });

  it('blocks access to public spaces/records when owner sets profileVisibility to private', async () => {
    mem.users[0].profile!.profileVisibility = 'private';

    expect((await request(app).get('/api/v1/spaces/10').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/records/1001').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/users/maya').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/users/maya/activity?year=2026').set('Authorization', `Bearer ${strangerToken}`)).status).toBe(403);

    // Owner still has full access
    expect((await request(app).get('/api/v1/records/1001').set('Authorization', `Bearer ${mayaToken}`)).status).toBe(200);
  });

  it('never returns private record media URLs to unauthorized viewers', async () => {
    mem.records[1].media = [
      {
        id: 501,
        mediaType: 'image',
        url: 'https://res.cloudinary.com/demo/image/authenticated/hobbyroom/prod/records/secret.png',
        mimeType: 'image/png',
        fileSize: 1234,
        sortOrder: 0,
        provider: 'cloudinary',
        publicId: 'hobbyroom/prod/records/secret',
        format: 'png',
        width: 100,
        height: 100,
        duration: null,
      },
    ];

    const strangerRes = await request(app)
      .get('/api/v1/records/1002')
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(strangerRes.status).toBe(403);
    expect(JSON.stringify(strangerRes.body)).not.toContain('secret.png');

    const ownerRes = await request(app)
      .get('/api/v1/records/1002')
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.media).toHaveLength(1);
  });
});
