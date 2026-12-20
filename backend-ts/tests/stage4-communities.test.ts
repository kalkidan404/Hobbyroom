import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const app = createApp();

async function login(email: string, password = 'Hobbyroom123!'): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.access_token as string;
}

describe('Stage 4: Communities & Memberships', () => {
  let mayaToken = '';
  let julianToken = '';
  let privateMemberToken = '';
  let suspendedToken = '';

  let mayaId = 0;
  let julianId = 0;
  let privateMemberId = 0;
  let suspendedUserId = 0;
  let firstHobbyId = 0;
  let createdSlug = '';

  beforeAll(async () => {
    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');

    const maya = await prisma.user.findUniqueOrThrow({ where: { email: 'maya@hobbyroom.app' } });
    const julian = await prisma.user.findUniqueOrThrow({ where: { email: 'julian@hobbyroom.app' } });
    mayaId = maya.id;
    julianId = julian.id;

    const hobby = await prisma.hobby.findFirstOrThrow();
    firstHobbyId = hobby.id;

    // Register a user with a private profile who joins a community
    const privReg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Private Community Member',
      username: 'priv_comm_member_s4',
      email: 'priv_s4@hobbyroom.app',
      password: 'Password123!',
    });
    expect(privReg.status).toBe(201);
    privateMemberToken = privReg.body.data.access_token;
    privateMemberId = privReg.body.data.user.id;

    await request(app)
      .put('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${privateMemberToken}`)
      .send({ profile_visibility: 'private' });

    // Register a user and then suspend them
    const suspReg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Suspended Member',
      username: 'susp_comm_member_s4',
      email: 'susp_s4@hobbyroom.app',
      password: 'Password123!',
    });
    expect(suspReg.status).toBe(201);
    suspendedToken = suspReg.body.data.access_token;
    suspendedUserId = suspReg.body.data.user.id;

    await prisma.user.update({
      where: { id: suspendedUserId },
      data: { isSuspended: true },
    });
  });

  afterAll(async () => {
    await prisma.blockedUser.deleteMany({
      where: { OR: [{ blockerId: julianId, blockedId: mayaId }] },
    });
    if (createdSlug) {
      await prisma.community.deleteMany({ where: { slug: createdSlug } });
    }
    if (privateMemberId || suspendedUserId) {
      await prisma.user.deleteMany({
        where: { id: { in: [privateMemberId, suspendedUserId].filter(Boolean) } },
      });
    }
    await prisma.$disconnect();
  });

  describe('Discovery, Filtering & Details', () => {
    it('lists communities with pagination, search, category and hobby filters', async () => {
      const listRes = await request(app).get('/api/v1/communities?per_page=3&page=1');
      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body.data)).toBe(true);
      expect(listRes.body.data.length).toBeLessThanOrEqual(3);
      expect(listRes.body.meta.per_page).toBe(3);

      const first = listRes.body.data[0];
      expect(first.slug).toBeDefined();
      expect(typeof first.member_count).toBe('number');

      const detailRes = await request(app).get(`/api/v1/communities/${first.slug}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.slug).toBe(first.slug);

      if (first.category_slug) {
        const byCat = await request(app).get(
          `/api/v1/communities?category=${first.category_slug}`,
        );
        expect(byCat.status).toBe(200);
        expect(
          byCat.body.data.every(
            (c: { category_slug: string }) => c.category_slug === first.category_slug,
          ),
        ).toBe(true);
      }

      if (first.hobby_slug) {
        const byHobby = await request(app).get(`/api/v1/communities?hobby=${first.hobby_slug}`);
        expect(byHobby.status).toBe(200);
        expect(
          byHobby.body.data.every((c: { hobby_slug: string }) => c.hobby_slug === first.hobby_slug),
        ).toBe(true);
      }

      const bySearch = await request(app).get(
        `/api/v1/communities?q=${encodeURIComponent(first.name.slice(0, 5))}`,
      );
      expect(bySearch.status).toBe(200);
      expect(bySearch.body.data.some((c: { id: number }) => c.id === first.id)).toBe(true);

      const missingRes = await request(app).get('/api/v1/communities/nonexistent-community-xyz');
      expect(missingRes.status).toBe(404);
    });
  });

  describe('Creation, Validation, Updates & Moderator Permissions', () => {
    it('validates input, prevents duplicate slugs, and forces is_featured=false for non-admins', async () => {
      const badRes = await request(app)
        .post('/api/v1/communities')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ name: 'A', hobby_id: firstHobbyId });
      expect(badRes.status).toBe(400);

      const createRes = await request(app)
        .post('/api/v1/communities')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          name: 'Stage 4 Sketchbook Circle',
          hobby_id: firstHobbyId,
          description: 'Weekly sketchbook prompts and critiques.',
          rules: 'Be kind and constructive.',
          is_featured: true,
        });
      expect(createRes.status).toBe(201);
      const comm = createRes.body.data;
      createdSlug = comm.slug;
      expect(comm.name).toBe('Stage 4 Sketchbook Circle');
      expect(comm.is_featured).toBe(false);
      expect(comm.is_member).toBe(true);
      expect(comm.member_count).toBe(1);

      const dupRes = await request(app)
        .post('/api/v1/communities')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          name: 'Stage 4 Sketchbook Circle',
          hobby_id: firstHobbyId,
        });
      expect(dupRes.status).toBe(409);
    });

    it('enforces owner & moderator permissions on updates, moderator assignment, and deletion', async () => {
      // Non-moderator Julian cannot update
      const forbiddenUpdate = await request(app)
        .put(`/api/v1/communities/${createdSlug}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ description: 'Hijacked' });
      expect(forbiddenUpdate.status).toBe(403);

      // Non-owner Julian cannot assign moderators
      const forbiddenMod = await request(app)
        .post(`/api/v1/communities/${createdSlug}/moderators`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ user_id: julianId });
      expect(forbiddenMod.status).toBe(403);

      // Owner Maya assigns Julian as moderator
      const assignMod = await request(app)
        .post(`/api/v1/communities/${createdSlug}/moderators`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ user_id: julianId });
      expect(assignMod.status).toBe(201);

      // Moderator Julian can now update community rules/description
      const modUpdate = await request(app)
        .put(`/api/v1/communities/${createdSlug}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ rules: 'Updated by moderator Julian.' });
      expect(modUpdate.status).toBe(200);
      expect(modUpdate.body.data.rules).toBe('Updated by moderator Julian.');

      // Moderator Julian still cannot delete the community (owner/admin only)
      const modDelete = await request(app)
        .delete(`/api/v1/communities/${createdSlug}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(modDelete.status).toBe(403);

      // Owner Maya removes Julian as moderator
      const removeMod = await request(app)
        .delete(`/api/v1/communities/${createdSlug}/moderators/${julianId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(removeMod.status).toBe(200);
    });
  });

  describe('Joining, Leaving, Member Privacy & Suspended/Blocked Users', () => {
    it('supports joining, duplicate-join prevention, my-communities, and leaving', async () => {
      const join1 = await request(app)
        .post(`/api/v1/communities/${createdSlug}/join`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(join1.status).toBe(200);
      expect(join1.body.data.is_member).toBe(true);
      expect(join1.body.data.member_count).toBe(2);

      // Duplicate join is idempotent and does not increment member_count
      const join2 = await request(app)
        .post(`/api/v1/communities/${createdSlug}/join`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(join2.status).toBe(200);
      expect(join2.body.data.member_count).toBe(2);

      const myRes = await request(app)
        .get('/api/v1/communities/my')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.data.some((c: { slug: string }) => c.slug === createdSlug)).toBe(true);

      const leaveRes = await request(app)
        .delete(`/api/v1/communities/${createdSlug}/join`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(leaveRes.status).toBe(200);
      expect(leaveRes.body.data.is_member).toBe(false);
      expect(leaveRes.body.data.member_count).toBe(1);
    });

    it('hides private-profile and blocked users in member listings and blocks suspended users', async () => {
      // Private-profile user joins community
      const privJoin = await request(app)
        .post(`/api/v1/communities/${createdSlug}/join`)
        .set('Authorization', `Bearer ${privateMemberToken}`);
      expect(privJoin.status).toBe(200);

      // Julian blocks Maya
      const blockRes = await request(app)
        .post('/api/v1/users/mayamakes/block')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(blockRes.status).toBe(200);

      // Julian views members: neither private-profile user nor blocked Maya should appear
      const membersRes = await request(app)
        .get(`/api/v1/communities/${createdSlug}/members`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(membersRes.status).toBe(200);
      const memberIds = membersRes.body.data.map((m: { id: number }) => m.id);
      expect(memberIds).not.toContain(privateMemberId);
      expect(memberIds).not.toContain(mayaId);

      // Suspended user cannot join or create communities
      const suspJoin = await request(app)
        .post(`/api/v1/communities/${createdSlug}/join`)
        .set('Authorization', `Bearer ${suspendedToken}`);
      expect(suspJoin.status).toBe(403);

      const suspCreate = await request(app)
        .post('/api/v1/communities')
        .set('Authorization', `Bearer ${suspendedToken}`)
        .send({ name: 'Blocked Community', hobby_id: firstHobbyId });
      expect(suspCreate.status).toBe(403);
    });

    it('allows owner to delete community', async () => {
      const delRes = await request(app)
        .delete(`/api/v1/communities/${createdSlug}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.deleted).toBe(true);

      const afterDel = await request(app).get(`/api/v1/communities/${createdSlug}`);
      expect(afterDel.status).toBe(404);
      createdSlug = '';
    });
  });
});
