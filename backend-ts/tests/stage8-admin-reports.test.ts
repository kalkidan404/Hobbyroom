import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { logger } from '../src/lib/logger.js';
import { prisma } from '../src/lib/prisma.js';

const app = createApp();

async function login(email: string, password = 'Hobbyroom123!'): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.access_token as string;
}

describe('Stage 8: Administration, Reporting, Moderation & Settings', () => {
  let adminToken = '';
  let modToken = '';
  let regularToken = '';
  let mayaToken = '';

  let adminId = 0;
  let modId = 0;
  let regularId = 0;
  let mayaId = 0;

  let testCatId = 0;
  let testHobbyId = 0;
  let testCommId = 0;
  let testPostId = 0;
  let privateRecordId = 0;
  let privateSpaceId = 0;
  let commReportId = 0;
  let globalReportId = 0;

  beforeAll(async () => {
    adminToken = await login('admin@hobbyroom.app');
    modToken = await login('julian@hobbyroom.app'); // seeded with role='moderator'
    mayaToken = await login('maya@hobbyroom.app');

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@hobbyroom.app' } });
    const mod = await prisma.user.findUniqueOrThrow({ where: { email: 'julian@hobbyroom.app' } });
    const maya = await prisma.user.findUniqueOrThrow({ where: { email: 'maya@hobbyroom.app' } });
    adminId = admin.id;
    modId = mod.id;
    mayaId = maya.id;

    const reg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Stage 8 Regular',
      username: 'regular_s8',
      email: 'regular_s8@hobbyroom.app',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    regularToken = reg.body.data.access_token;
    regularId = reg.body.data.user.id;

    // Create a private record owned by Maya for inaccessible-report testing
    const privSpace = await prisma.hobbySpace.create({
      data: {
        userId: mayaId,
        name: 'Stage 8 Private Space',
        slug: 's8-priv-space',
        visibility: 'private',
        startedAt: new Date(),
      },
    });
    privateSpaceId = privSpace.id;

    const privRec = await prisma.hobbyRecord.create({
      data: {
        hobbySpaceId: privSpace.id,
        userId: mayaId,
        title: 'Stage 8 Secret Record',
        visibility: 'private',
        activityDate: new Date(),
      },
    });
    privateRecordId = privRec.id;
  });

  afterAll(async () => {
    if (commReportId || globalReportId) {
      await prisma.report.deleteMany({
        where: { id: { in: [commReportId, globalReportId].filter(Boolean) } },
      });
    }
    if (testPostId) {
      await prisma.post.deleteMany({ where: { id: testPostId } });
    }
    if (privateRecordId) {
      await prisma.hobbyRecord.deleteMany({ where: { id: privateRecordId } });
    }
    if (privateSpaceId) {
      await prisma.hobbySpace.deleteMany({ where: { id: privateSpaceId } });
    }
    if (testCommId) {
      await prisma.community.deleteMany({ where: { id: testCommId } });
    }
    if (testHobbyId) {
      await prisma.hobby.deleteMany({ where: { id: testHobbyId } });
    }
    if (testCatId) {
      await prisma.category.deleteMany({ where: { id: testCatId } });
    }
    if (regularId) {
      await prisma.user.deleteMany({ where: { id: regularId } });
    }
    await prisma.$disconnect();
  });

  describe('Admin Authorization, Users, Roles & Catalog Management', () => {
    it('enforces admin-only authorization and exposes safe dashboard stats', async () => {
      const regStats = await request(app)
        .get('/api/v1/admin/stats')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(regStats.status).toBe(403);

      const modUsers = await request(app)
        .get('/api/v1/admin/users')
        .set('Authorization', `Bearer ${modToken}`);
      expect(modUsers.status).toBe(403);

      const adminStats = await request(app)
        .get('/api/v1/admin/stats')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminStats.status).toBe(200);
      expect(adminStats.body.data.total_users).toBeGreaterThanOrEqual(4);

      const adminUsers = await request(app)
        .get('/api/v1/admin/users?q=regular_s8')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminUsers.status).toBe(200);
      expect(adminUsers.body.data.length).toBe(1);
      expect(adminUsers.body.data[0].password_hash).toBeUndefined();
      expect(adminUsers.body.data[0].passwordHash).toBeUndefined();
    });

    it('supports user suspension/reinstatement, role restrictions, and audit logging', async () => {
      const logSpy = vi.spyOn(logger, 'info');

      // Cannot suspend self
      const selfSusp = await request(app)
        .patch(`/api/v1/admin/users/${adminId}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(selfSusp.status).toBe(400);

      // Cannot change own role
      const selfRole = await request(app)
        .patch(`/api/v1/admin/users/${adminId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'user' });
      expect(selfRole.status).toBe(403);

      // Regular user cannot elevate own role
      const regRole = await request(app)
        .patch(`/api/v1/admin/users/${regularId}/role`)
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ role: 'admin' });
      expect(regRole.status).toBe(403);

      // Admin suspends regular user -> regular user loses access -> admin restores
      const suspRes = await request(app)
        .patch(`/api/v1/admin/users/${regularId}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(suspRes.status).toBe(200);
      expect(suspRes.body.data.is_suspended).toBe(true);

      const blockedMe = await request(app)
        .get('/api/v1/settings')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(blockedMe.status).toBe(403);

      const restoreRes = await request(app)
        .patch(`/api/v1/admin/users/${regularId}/restore`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(restoreRes.status).toBe(200);
      expect(restoreRes.body.data.is_suspended).toBe(false);

      // Invalid role rejected
      const badRole = await request(app)
        .patch(`/api/v1/admin/users/${regularId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'superadmin' });
      expect(badRole.status).toBe(400);

      // Valid role update
      const modRole = await request(app)
        .patch(`/api/v1/admin/users/${regularId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'moderator' });
      expect(modRole.status).toBe(200);

      // Revert back to user
      await request(app)
        .patch(`/api/v1/admin/users/${regularId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'user' });

      expect(logSpy).toHaveBeenCalled();
      logSpy.mockRestore();
    });

    it('manages categories, hobbies, communities, and community moderators', async () => {
      const catRes = await request(app)
        .post('/api/v1/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Stage 8 Admin Cat', description: 'Test cat' });
      expect(catRes.status).toBe(201);
      testCatId = catRes.body.data.id;

      const hobbyRes = await request(app)
        .post('/api/v1/admin/hobbies')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Stage 8 Admin Hobby', category_id: testCatId });
      expect(hobbyRes.status).toBe(201);
      testHobbyId = hobbyRes.body.data.id;

      const commRes = await request(app)
        .post('/api/v1/admin/communities')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Stage 8 Moderated Club', hobby_id: testHobbyId });
      expect(commRes.status).toBe(201);
      testCommId = commRes.body.data.id;

      const assignRes = await request(app)
        .post(`/api/v1/admin/communities/${testCommId}/moderators`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ user_id: modId });
      expect(assignRes.status).toBe(200);
    });
  });

  describe('Reports, Community Moderation Scope & Content Removal', () => {
    it('validates reports, prevents self/private/duplicate reports, and restricts report visibility', async () => {
      // Cannot report self
      const selfRep = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ target_type: 'user', target_id: regularId, reason: 'Self' });
      expect(selfRep.status).toBe(400);

      // Cannot report private inaccessible record
      const privRep = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ target_type: 'record', target_id: privateRecordId, reason: 'Hidden' });
      expect(privRep.status).toBe(404);

      // Maya creates a public post inside testCommId
      const postRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          community_id: testCommId,
          title: 'Reported Community Post',
          body: 'Spam content here.',
          visibility: 'public',
        });
      expect(postRes.status).toBe(201);
      testPostId = postRes.body.data.id;

      // Regular user reports the community post
      const rep1 = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({
          target_type: 'post',
          target_id: testPostId,
          reason: 'Spam',
          details: 'Off-topic promotional post',
        });
      expect(rep1.status).toBe(201);
      commReportId = rep1.body.data.id;

      // Duplicate pending report rejected with 409
      const dupRep = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ target_type: 'post', target_id: testPostId, reason: 'Spam again' });
      expect(dupRep.status).toBe(409);

      // Platform-wide user report (no communityId)
      const globalRep = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ target_type: 'user', target_id: mayaId, reason: 'Impersonation' });
      expect(globalRep.status).toBe(201);
      globalReportId = globalRep.body.data.id;

      // Regular user cannot list admin reports
      const regAdminRep = await request(app)
        .get('/api/v1/admin/reports')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(regAdminRep.status).toBe(403);

      // Regular user can view own reports via /reports/my
      const myReps = await request(app)
        .get('/api/v1/reports/my')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(myReps.status).toBe(200);
      expect(myReps.body.data.some((r: { id: number }) => r.id === commReportId)).toBe(true);
    });

    it('scopes community moderators to assigned communities and enforces report status transitions', async () => {
      // Community moderator Julian sees commReportId, NOT globalReportId
      const modReps = await request(app)
        .get('/api/v1/admin/reports?status=pending')
        .set('Authorization', `Bearer ${modToken}`);
      expect(modReps.status).toBe(200);
      const modRepIds = modReps.body.data.map((r: { id: number }) => r.id);
      expect(modRepIds).toContain(commReportId);
      expect(modRepIds).not.toContain(globalReportId);

      // Community moderator cannot resolve platform-wide report
      const modGlobalResolve = await request(app)
        .patch(`/api/v1/admin/reports/${globalReportId}`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ action: 'dismiss' });
      expect(modGlobalResolve.status).toBe(403);

      // Community moderator resolves commReportId and removes reported post
      const modResolve = await request(app)
        .patch(`/api/v1/admin/reports/${commReportId}`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ action: 'resolve', resolution_note: 'Removed spam', remove_content: true });
      expect(modResolve.status).toBe(200);
      expect(modResolve.body.data.status).toBe('resolved');

      // Re-resolving already-resolved report returns 409
      const reResolve = await request(app)
        .patch(`/api/v1/admin/reports/${commReportId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'dismiss' });
      expect(reResolve.status).toBe(409);

      // Removed post is no longer accessible
      const getRemoved = await request(app).get(`/api/v1/posts/${testPostId}`);
      expect(getRemoved.status).toBe(404);

      // Admin dismisses platform-wide report
      const adminDismiss = await request(app)
        .patch(`/api/v1/admin/reports/${globalReportId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'dismiss', resolution_note: 'No violation' });
      expect(adminDismiss.status).toBe(200);
      expect(adminDismiss.body.data.status).toBe('dismissed');
    });
  });

  describe('Settings & Password Management', () => {
    it('retrieves and updates settings and changes password securely', async () => {
      const getRes = await request(app)
        .get('/api/v1/settings')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.username).toBe('regular_s8');

      const putRes = await request(app)
        .put('/api/v1/settings')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ allow_messages_from: 'following', notify_likes: false });
      expect(putRes.status).toBe(200);
      expect(putRes.body.data.allow_messages_from).toBe('following');
      expect(putRes.body.data.notify_likes).toBe(false);

      const badPw = await request(app)
        .put('/api/v1/settings/password')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ current_password: 'WrongPassword', new_password: 'NewPassword123!' });
      expect(badPw.status).toBe(400);

      const goodPw = await request(app)
        .put('/api/v1/settings/password')
        .set('Authorization', `Bearer ${regularToken}`)
        .send({ current_password: 'Password123!', new_password: 'NewPassword123!' });
      expect(goodPw.status).toBe(200);

      const loginNew = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'regular_s8@hobbyroom.app', password: 'NewPassword123!' });
      expect(loginNew.status).toBe(200);
    });
  });
});
