import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

// In-memory store for deterministic, fast API + privacy verification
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

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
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
  if (where.recordType !== undefined && r.recordType !== where.recordType) return false;
  if (where.visibility !== undefined) {
    if (typeof where.visibility === 'string' && r.visibility !== where.visibility) return false;
    if (typeof where.visibility === 'object' && where.visibility !== null) {
      const cond = where.visibility as { in?: string[] };
      if (cond.in && !cond.in.includes(r.visibility)) return false;
    }
  }
  if (where.hobbySpace && typeof where.hobbySpace === 'object') {
    const space = mem.spaces.find((s) => s.id === r.hobbySpaceId);
    const isCond = (where.hobbySpace as { is?: { visibility?: string | { in?: string[] } } }).is;
    if (!space || !isCond) return false;
    if (typeof isCond.visibility === 'string' && space.visibility !== isCond.visibility) return false;
    if (typeof isCond.visibility === 'object' && isCond.visibility?.in && !isCond.visibility.in.includes(space.visibility)) {
      return false;
    }
  }
  if (where.activityDate !== undefined) {
    if (where.activityDate instanceof Date) {
      if (dateKey(r.activityDate) !== dateKey(where.activityDate)) return false;
    } else if (typeof where.activityDate === 'object' && where.activityDate !== null) {
      const cond = where.activityDate as { gte?: Date; lte?: Date };
      if (cond.gte && r.activityDate < cond.gte) return false;
      if (cond.lte && r.activityDate > cond.lte) return false;
    }
  }
  if (where.media && typeof where.media === 'object') {
    const someCond = (where.media as { some?: { mediaType?: string } }).some;
    if (someCond) {
      if (someCond.mediaType) {
        if (!r.media.some((m) => m.mediaType === someCond.mediaType)) return false;
      } else if (r.media.length === 0) {
        return false;
      }
    }
  }
  if (Array.isArray(where.AND)) {
    for (const sub of where.AND) {
      if (!matchesRecordWhere(r, sub as Record<string, unknown>)) return false;
    }
  }
  if (Array.isArray(where.OR)) {
    const qMatch = where.OR.some((clause: Record<string, unknown>) => {
      if (clause.projectId === null) return r.projectId === null;
      if (clause.project && typeof clause.project === 'object') {
        if (r.projectId === null) return false;
        const proj = mem.projects.find((p) => p.id === r.projectId);
        const visCond = (clause.project as { is?: { visibility?: string | { in?: string[] } } }).is?.visibility;
        if (!proj || !visCond) return false;
        if (typeof visCond === 'string') return proj.visibility === visCond;
        if (visCond.in) return visCond.in.includes(proj.visibility);
        return false;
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
    if (!qMatch) return false;
  }
  return true;
}

vi.mock('../src/lib/prisma.js', () => {
  const prismaMock = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: number } }) => {
        const u = mem.users.find((x) => x.id === where.id);
        return u ?? null;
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
      findMany: vi.fn(async ({ where }: { where?: { userId?: number } }) => {
        return mem.spaces
          .filter((s) => (where?.userId !== undefined ? s.userId === where.userId : true))
          .map((s) => ({
            ...s,
            owner: mem.users.find((u) => u.id === s.userId) ?? null,
            records: mem.records.filter((r) => r.hobbySpaceId === s.id).map((r) => ({ visibility: r.visibility, isRemoved: r.isRemoved })),
            projects: mem.projects.filter((p) => p.hobbySpaceId === s.id).map((p) => ({ visibility: p.visibility })),
          }));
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
          records: [],
        };
      }),
      groupBy: vi.fn(async ({ where }: { where: { userId?: number; hobbySpaceId?: number; visibility?: { in?: string[] } } }) => {
        const filtered = mem.projects.filter((p) => {
          if (where.userId !== undefined && p.userId !== where.userId) return false;
          if (where.hobbySpaceId !== undefined && p.hobbySpaceId !== where.hobbySpaceId) return false;
          if (where.visibility?.in && !where.visibility.in.includes(p.visibility)) return false;
          return true;
        });
        const counts = new Map<string, number>();
        for (const p of filtered) {
          counts.set(p.status, (counts.get(p.status) ?? 0) + 1);
        }
        return Array.from(counts.entries()).map(([status, count]) => ({ status, _count: { id: count } }));
      }),
    },
    hobbyRecord: {
      count: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return mem.records.filter((r) => matchesRecordWhere(r, where)).length;
      }),
      findMany: vi.fn(async ({ where, orderBy, skip = 0, take = 15 }: { where: Record<string, unknown>; orderBy?: { activityDate?: 'asc' | 'desc' }[]; skip?: number; take?: number }) => {
        const dir = orderBy?.[0]?.activityDate === 'asc' ? 1 : -1;
        const rows = mem.records
          .filter((r) => matchesRecordWhere(r, where))
          .sort((a, b) => {
            const diff = a.activityDate.getTime() - b.activityDate.getTime();
            if (diff !== 0) return diff * dir;
            return (a.createdAt.getTime() - b.createdAt.getTime()) * dir;
          })
          .slice(skip, skip + take);

        return rows.map((r) => {
          const space = mem.spaces.find((s) => s.id === r.hobbySpaceId)!;
          const proj = r.projectId ? mem.projects.find((p) => p.id === r.projectId) ?? null : null;
          return {
            ...r,
            hobbySpace: { id: space.id, name: space.name, userId: space.userId, visibility: space.visibility },
            project: proj ? { id: proj.id, title: proj.title } : null,
            owner: mem.users.find((u) => u.id === r.userId) ?? null,
            recordTags: r.tags.map((name, idx) => ({ tag: { id: idx + 1, name, slug: name.toLowerCase() } })),
            likes: [],
            comments: [],
          };
        });
      }),
      aggregate: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const rows = mem.records.filter((r) => matchesRecordWhere(r, where));
        if (rows.length === 0) {
          return { _count: { id: 0 }, _min: { activityDate: null }, _max: { activityDate: null } };
        }
        const sorted = [...rows].sort((a, b) => a.activityDate.getTime() - b.activityDate.getTime());
        return {
          _count: { id: rows.length },
          _min: { activityDate: sorted[0].activityDate },
          _max: { activityDate: sorted[sorted.length - 1].activityDate },
        };
      }),
      groupBy: vi.fn(async ({ by, where }: { by: string[]; where: Record<string, unknown> }) => {
        const rows = mem.records.filter((r) => matchesRecordWhere(r, where));
        if (by.includes('hobbySpaceId')) {
          const map = new Map<string, { activityDate: Date; hobbySpaceId: number; count: number }>();
          for (const r of rows) {
            const key = `${dateKey(r.activityDate)}::${r.hobbySpaceId}`;
            const cur = map.get(key);
            if (cur) cur.count += 1;
            else map.set(key, { activityDate: r.activityDate, hobbySpaceId: r.hobbySpaceId, count: 1 });
          }
          return Array.from(map.values()).map((v) => ({
            activityDate: v.activityDate,
            hobbySpaceId: v.hobbySpaceId,
            _count: { id: v.count },
          }));
        }
        const map = new Map<string, { activityDate: Date; count: number }>();
        for (const r of rows) {
          const key = dateKey(r.activityDate);
          const cur = map.get(key);
          if (cur) cur.count += 1;
          else map.set(key, { activityDate: r.activityDate, count: 1 });
        }
        return Array.from(map.values()).map((v) => ({
          activityDate: v.activityDate,
          _count: { id: v.count },
        }));
      }),
    },
  };
  return { prisma: prismaMock };
});

import { createApp } from '../src/app.js';

const app = createApp();

describe('GitHub-Inspired Progress Tracking & Privacy', () => {
  let mayaToken = '';
  let followerToken = '';
  let strangerToken = '';
  let emptyUserToken = '';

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
      {
        id: 4,
        email: 'empty@example.com',
        username: 'empty',
        role: 'user',
        isActive: true,
        isSuspended: false,
        createdAt: dUtc('2024-01-01'),
        profile: { fullName: 'New User', avatarUrl: null, profileVisibility: 'public' },
      },
    ];
    mem.follows = [{ followerId: 2, followingId: 1 }];
    mem.blocks = [];
    mem.spaces = [
      {
        id: 10,
        userId: 1,
        name: 'Watercolour',
        slug: 'watercolour',
        description: 'Painting studies',
        coverUrl: null,
        icon: 'sparkles',
        startedAt: dUtc('2024-03-01'),
        visibility: 'public',
        tags: ['art'],
        createdAt: dUtc('2024-03-01'),
        updatedAt: dUtc('2026-06-01'),
      },
      {
        id: 11,
        userId: 1,
        name: 'Mechanical Keyboards',
        slug: 'mechanical-keyboards',
        description: 'Private builds',
        coverUrl: null,
        icon: 'sparkles',
        startedAt: dUtc('2025-01-15'),
        visibility: 'private',
        tags: ['diy'],
        createdAt: dUtc('2025-01-15'),
        updatedAt: dUtc('2026-06-01'),
      },
    ];
    mem.projects = [
      {
        id: 100,
        hobbySpaceId: 10,
        userId: 1,
        title: 'Botanical Sketchbook',
        description: 'Completed series',
        coverUrl: null,
        status: 'completed',
        visibility: 'public',
        createdAt: dUtc('2025-02-01'),
        updatedAt: dUtc('2025-05-01'),
      },
      {
        id: 101,
        hobbySpaceId: 10,
        userId: 1,
        title: 'Private Secret Gift',
        description: 'Hidden project',
        coverUrl: null,
        status: 'active',
        visibility: 'private',
        createdAt: dUtc('2026-01-01'),
        updatedAt: dUtc('2026-01-01'),
      },
    ];

    mem.records = [
      // Historical 2024 record
      {
        id: 1001,
        hobbySpaceId: 10,
        projectId: 100,
        userId: 1,
        title: 'First wash',
        notes: 'Historical backdated session',
        recordType: 'practice',
        externalLink: null,
        activityDate: dUtc('2024-04-10'),
        visibility: 'public',
        isRemoved: false,
        createdAt: dUtc('2026-05-01'), // created later, activityDate in 2024
        updatedAt: dUtc('2026-05-01'),
        media: [{ id: 1, mediaType: 'image', url: '/img1.jpg', mimeType: 'image/jpeg', fileSize: 100, sortOrder: 0, provider: 'local', publicId: null, format: null, width: null, height: null, duration: null }],
        tags: ['wash'],
      },
      // Two records on the same date (2026-05-12) in Space 10: 1 public, 1 private
      {
        id: 1002,
        hobbySpaceId: 10,
        projectId: 100,
        userId: 1,
        title: 'Morning leaf study',
        notes: 'Public entry',
        recordType: 'creation',
        externalLink: null,
        activityDate: dUtc('2026-05-12'),
        visibility: 'public',
        isRemoved: false,
        createdAt: dUtc('2026-05-12'),
        updatedAt: dUtc('2026-05-12'),
        media: [{ id: 2, mediaType: 'image', url: '/img2.jpg', mimeType: 'image/jpeg', fileSize: 100, sortOrder: 0, provider: 'local', publicId: null, format: null, width: null, height: null, duration: null }],
        tags: ['botanical'],
      },
      {
        id: 1003,
        hobbySpaceId: 10,
        projectId: null,
        userId: 1,
        title: 'Private messy experiment',
        notes: 'Should never leak to public',
        recordType: 'experiment',
        externalLink: null,
        activityDate: dUtc('2026-05-12'),
        visibility: 'private',
        isRemoved: false,
        createdAt: dUtc('2026-05-12'),
        updatedAt: dUtc('2026-05-12'),
        media: [],
        tags: ['private-note'],
      },
      // Followers-only record on 2026-05-14 in Space 10
      {
        id: 1004,
        hobbySpaceId: 10,
        projectId: null,
        userId: 1,
        title: 'Followers studio update',
        notes: 'Visible to followers only',
        recordType: 'reflection',
        externalLink: null,
        activityDate: dUtc('2026-05-14'),
        visibility: 'followers',
        isRemoved: false,
        createdAt: dUtc('2026-05-14'),
        updatedAt: dUtc('2026-05-14'),
        media: [],
        tags: [],
      },
      // Record in private Space 11 on 2026-05-12
      {
        id: 1005,
        hobbySpaceId: 11,
        projectId: null,
        userId: 1,
        title: 'Lubing switches',
        notes: 'Krytox 205g0',
        recordType: 'practice',
        externalLink: null,
        activityDate: dUtc('2026-05-12'),
        visibility: 'private',
        isRemoved: false,
        createdAt: dUtc('2026-05-12'),
        updatedAt: dUtc('2026-05-12'),
        media: [],
        tags: ['switches'],
      },
    ];

    mayaToken = signAccessToken(1);
    followerToken = signAccessToken(2);
    strangerToken = signAccessToken(3);
    emptyUserToken = signAccessToken(4);
  });

  it('1, 3, 4, 5, 6. Individual Hobby Space activity counts historical dates, same-date multiples, empty dates, and year navigation', async () => {
    // 2026 view for owner
    const res2026 = await request(app)
      .get('/api/v1/spaces/10/activity?year=2026')
      .set('Authorization', `Bearer ${mayaToken}`);

    expect(res2026.status).toBe(200);
    expect(res2026.body.data.year).toBe(2026);
    expect(res2026.body.data.available_years).toContain(2024);
    expect(res2026.body.data.available_years).toContain(2026);
    expect(res2026.body.data.started_at).toBe('2024-03-01');
    expect(res2026.body.data.first_activity_date).toBe('2024-04-10');
    expect(res2026.body.data.last_activity_date).toBe('2026-05-14');
    expect(res2026.body.data.total_records).toBe(4);
    expect(res2026.body.data.total_projects).toBe(2);
    expect(res2026.body.data.completed_projects).toBe(1);
    expect(res2026.body.data.days).toEqual([
      { date: '2026-05-12', count: 2 },
      { date: '2026-05-14', count: 1 },
    ]);

    // Year navigation to 2024 counts record by activityDate (2024-04-10), not createdAt (2026-05-01)
    const res2024 = await request(app)
      .get('/api/v1/spaces/10/activity?year=2024')
      .set('Authorization', `Bearer ${mayaToken}`);

    expect(res2024.status).toBe(200);
    expect(res2024.body.data.days).toEqual([{ date: '2024-04-10', count: 1 }]);
    expect(res2024.body.data.total_records_in_year).toBe(1);
  });

  it('2, 13. Aggregated My Hobbies activity aggregates across multiple Hobby Spaces', async () => {
    const res = await request(app)
      .get('/api/v1/spaces/activity?year=2026')
      .set('Authorization', `Bearer ${mayaToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.total_spaces).toBe(2);
    expect(res.body.data.total_records).toBe(5);
    expect(res.body.data.days).toEqual([
      {
        date: '2026-05-12',
        count: 3,
        spaces: [
          { space_id: 10, space_name: 'Watercolour', count: 2 },
          { space_id: 11, space_name: 'Mechanical Keyboards', count: 1 },
        ],
      },
      {
        date: '2026-05-14',
        count: 1,
        spaces: [{ space_id: 10, space_name: 'Watercolour', count: 1 }],
      },
    ]);
  });

  it('7, 8. Timeline sorting (newest/oldest), filtering (record_type, date_from/date_to, has_media), and pagination', async () => {
    const oldest = await request(app)
      .get('/api/v1/records?space_id=10&sort=oldest&per_page=2&page=1')
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(oldest.status).toBe(200);
    expect(oldest.body.data.map((r: { id: number }) => r.id)).toEqual([1001, 1002]);
    expect(oldest.body.meta.has_next).toBe(true);

    const page2 = await request(app)
      .get('/api/v1/records?space_id=10&sort=oldest&per_page=2&page=2')
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data.map((r: { id: number }) => r.id)).toEqual([1003, 1004]);
    expect(page2.body.meta.has_next).toBe(false);

    const byType = await request(app)
      .get('/api/v1/records?space_id=10&record_type=experiment')
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(byType.status).toBe(200);
    expect(byType.body.data.map((r: { id: number }) => r.id)).toEqual([1003]);

    const byMedia = await request(app)
      .get('/api/v1/records?space_id=10&has_media=image')
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(byMedia.status).toBe(200);
    expect(byMedia.body.data.map((r: { id: number }) => r.id)).toEqual([1002, 1001]);

    const byDateRange = await request(app)
      .get('/api/v1/records?space_id=10&date_from=2026-05-14&date_to=2026-05-14')
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(byDateRange.status).toBe(200);
    expect(byDateRange.body.data.map((r: { id: number }) => r.id)).toEqual([1004]);
  });

  it('9, 10, 11. Enforces privacy for private spaces/records and followers-only visibility on activity graphs & timelines', async () => {
    // Private space returns 403 to stranger
    const privSpace = await request(app)
      .get('/api/v1/spaces/11/activity?year=2026')
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(privSpace.status).toBe(403);

    // Public space activity for stranger excludes private (1003) and followers (1004) records
    const strangerActivity = await request(app)
      .get('/api/v1/spaces/10/activity?year=2026')
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(strangerActivity.status).toBe(200);
    expect(strangerActivity.body.data.total_records).toBe(2); // only 1001 & 1002
    expect(strangerActivity.body.data.total_projects).toBe(1); // excludes private project 101
    expect(strangerActivity.body.data.days).toEqual([{ date: '2026-05-12', count: 1 }]);

    // Public space activity for authorized follower includes followers-only (1004), excludes private (1003)
    const followerActivity = await request(app)
      .get('/api/v1/spaces/10/activity?year=2026')
      .set('Authorization', `Bearer ${followerToken}`);
    expect(followerActivity.status).toBe(200);
    expect(followerActivity.body.data.total_records).toBe(3); // 1001, 1002, 1004
    expect(followerActivity.body.data.days).toEqual([
      { date: '2026-05-12', count: 1 },
      { date: '2026-05-14', count: 1 },
    ]);

    // Timeline for follower includes 1004, excludes 1003
    const followerRecords = await request(app)
      .get('/api/v1/records?space_id=10')
      .set('Authorization', `Bearer ${followerToken}`);
    expect(followerRecords.status).toBe(200);
    expect(followerRecords.body.data.map((r: { id: number }) => r.id)).toEqual([1004, 1002, 1001]);
  });

  it('12. Handles users with no records cleanly', async () => {
    const res = await request(app)
      .get('/api/v1/spaces/activity?year=2026')
      .set('Authorization', `Bearer ${emptyUserToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.total_spaces).toBe(0);
    expect(res.body.data.total_records).toBe(0);
    expect(res.body.data.first_activity_date).toBeNull();
    expect(res.body.data.last_activity_date).toBeNull();
    expect(res.body.data.days).toEqual([]);
  });
});
