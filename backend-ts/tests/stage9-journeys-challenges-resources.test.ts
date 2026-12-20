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

describe('Stage 9: Learning Journeys, Challenges & Resources', () => {
  let adminToken = '';
  let mayaToken = '';
  let julianToken = '';
  let hobbyId = 0;

  let publicJourneyId = 0;
  let privateJourneyId = 0;
  let challengeSlug = '';
  let resourceId = 0;
  let postId = 0;

  beforeAll(async () => {
    adminToken = await login('admin@hobbyroom.app');
    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');

    const hobby = await prisma.hobby.findFirstOrThrow();
    hobbyId = hobby.id;
  });

  afterAll(async () => {
    if (publicJourneyId || privateJourneyId) {
      await prisma.learningJourney.deleteMany({
        where: { id: { in: [publicJourneyId, privateJourneyId].filter(Boolean) } },
      });
    }
    if (challengeSlug) {
      await prisma.challenge.deleteMany({ where: { slug: challengeSlug } });
    }
    if (resourceId) {
      await prisma.resource.deleteMany({ where: { id: resourceId } });
    }
    if (postId) {
      await prisma.post.deleteMany({ where: { id: postId } });
    }
    await prisma.$disconnect();
  });

  describe('Learning Journeys, Milestones, Goals & Notes', () => {
    it('creates journeys with goals/milestones, enforces privacy, and updates progress on milestone completion', async () => {
      const createPub = await request(app)
        .post('/api/v1/journeys')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          title: 'Learning Gouache Landscapes',
          description: 'Exploring opaque watercolour techniques.',
          hobby_id: hobbyId,
          visibility: 'public',
          goals: ['Paint 5 plein air studies'],
          milestones: [{ title: 'Mix neutral grays' }],
        });
      expect(createPub.status).toBe(201);
      publicJourneyId = createPub.body.data.id;
      expect(createPub.body.data.goals).toHaveLength(1);
      expect(createPub.body.data.milestones).toHaveLength(1);
      expect(createPub.body.data.progress_percent).toBe(0);

      const createPriv = await request(app)
        .post('/api/v1/journeys')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          title: 'Private Guitar Drills',
          visibility: 'private',
        });
      expect(createPriv.status).toBe(201);
      privateJourneyId = createPriv.body.data.id;

      // Non-owner cannot view private journey
      const julianGetPriv = await request(app)
        .get(`/api/v1/journeys/${privateJourneyId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianGetPriv.status).toBe(403);

      // Listing by username excludes Maya's private journey for Julian
      const listMayaForJulian = await request(app)
        .get('/api/v1/journeys?username=mayamakes')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(listMayaForJulian.status).toBe(200);
      expect(
        listMayaForJulian.body.data.some((j: { id: number }) => j.id === privateJourneyId),
      ).toBe(false);

      // Non-owner cannot modify or add milestones/notes
      const julianAddMs = await request(app)
        .post(`/api/v1/journeys/${publicJourneyId}/milestones`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ title: 'Unauthorized' });
      expect(julianAddMs.status).toBe(403);

      // Owner completes the milestone -> progress 100% and status='completed'
      const msId = createPub.body.data.milestones[0].id as number;
      const completeMs = await request(app)
        .put(`/api/v1/journeys/${publicJourneyId}/milestones/${msId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ is_completed: true });
      expect(completeMs.status).toBe(200);
      expect(completeMs.body.data.progress_percent).toBe(100);
      expect(completeMs.body.data.status).toBe('completed');

      // Owner adds a learning note
      const addNote = await request(app)
        .post(`/api/v1/journeys/${publicJourneyId}/notes`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ content: 'Ultramarine + burnt umber makes a great warm gray.', milestone_id: msId });
      expect(addNote.status).toBe(201);
      expect(addNote.body.data.notes).toHaveLength(1);

      // Owner deletes milestone and private journey
      const delMs = await request(app)
        .delete(`/api/v1/journeys/${publicJourneyId}/milestones/${msId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delMs.status).toBe(200);
      expect(delMs.body.data.milestones).toHaveLength(0);

      const delPriv = await request(app)
        .delete(`/api/v1/journeys/${privateJourneyId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delPriv.status).toBe(200);
      privateJourneyId = 0;
    });
  });

  describe('Challenges & Submissions', () => {
    it('enforces creation permissions, supports join/leave, and accepts progress submissions', async () => {
      // Regular user Maya cannot create a challenge
      const mayaCreate = await request(app)
        .post('/api/v1/challenges')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ title: 'Unauthorized Challenge', hobby_id: hobbyId });
      expect(mayaCreate.status).toBe(403);

      // Admin creates an active challenge
      const adminCreate = await request(app)
        .post('/api/v1/challenges')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Stage 9 Sketch-a-Day',
          hobby_id: hobbyId,
          description: 'One quick sketch every day.',
          start_date: '2026-01-01',
          end_date: '2027-01-01',
          is_featured: true,
        });
      expect(adminCreate.status).toBe(201);
      challengeSlug = adminCreate.body.data.slug;
      expect(adminCreate.body.data.phase).toBe('active');

      // List challenges
      const listRes = await request(app).get('/api/v1/challenges?tab=active');
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.some((c: { slug: string }) => c.slug === challengeSlug)).toBe(true);

      // Maya joins challenge
      const joinRes = await request(app)
        .post(`/api/v1/challenges/${challengeSlug}/join`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(joinRes.status).toBe(200);
      expect(joinRes.body.data.is_joined).toBe(true);

      // Maya submits progress and marks completed
      const subRes = await request(app)
        .post(`/api/v1/challenges/${challengeSlug}/submissions`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ notes: 'Completed all 7 sketches!', mark_completed: true });
      expect(subRes.status).toBe(201);
      expect(subRes.body.data.notes).toBe('Completed all 7 sketches!');

      // Challenge details include participant and submission
      const detailRes = await request(app)
        .get(`/api/v1/challenges/${challengeSlug}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.submissions).toHaveLength(1);
      expect(detailRes.body.data.participants[0].status).toBe('completed');

      // Maya leaves challenge
      const leaveRes = await request(app)
        .delete(`/api/v1/challenges/${challengeSlug}/join`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(leaveRes.status).toBe(200);
      expect(leaveRes.body.data.is_joined).toBe(false);
    });
  });

  describe('Resources CRUD, Search, Saved Compatibility & Post Update', () => {
    it('validates, creates, filters, updates, saves, and deletes resources', async () => {
      const badUrl = await request(app)
        .post('/api/v1/resources')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ title: 'Bad Link', hobby_id: hobbyId, external_url: 'javascript:alert(1)' });
      expect(badUrl.status).toBe(400);

      const createRes = await request(app)
        .post('/api/v1/resources')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          title: 'Stage 9 Color Mixing Guide',
          description: 'Triadic palette reference.',
          hobby_id: hobbyId,
          resource_type: 'guide',
          external_url: 'https://example.com/color-guide',
        });
      expect(createRes.status).toBe(201);
      resourceId = createRes.body.data.id;

      const searchRes = await request(app).get('/api/v1/resources?type=guide&q=Color');
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.some((r: { id: number }) => r.id === resourceId)).toBe(true);

      const detailRes = await request(app).get(`/api/v1/resources/${resourceId}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.title).toBe('Stage 9 Color Mixing Guide');

      // Non-author cannot edit or delete
      const julianEdit = await request(app)
        .put(`/api/v1/resources/${resourceId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ title: 'Hijacked' });
      expect(julianEdit.status).toBe(403);

      // Author edits
      const mayaEdit = await request(app)
        .put(`/api/v1/resources/${resourceId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ title: 'Stage 9 Updated Color Guide' });
      expect(mayaEdit.status).toBe(200);
      expect(mayaEdit.body.data.title).toBe('Stage 9 Updated Color Guide');

      // Julian saves resource -> appears in /saved?tab=resources
      const saveRes = await request(app)
        .post(`/api/v1/saved/resources/${resourceId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(saveRes.status).toBe(200);

      const savedList = await request(app)
        .get('/api/v1/saved?tab=resources')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedList.body.data.some((r: { id: number }) => r.id === resourceId)).toBe(true);

      // Author deletes resource -> disappears from saved list
      const delRes = await request(app)
        .delete(`/api/v1/resources/${resourceId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delRes.status).toBe(200);
      resourceId = 0;

      const savedListAfter = await request(app)
        .get('/api/v1/saved?tab=resources')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedListAfter.body.data).toHaveLength(0);
    });

    it('supports author-only PUT /api/v1/posts/:postId', async () => {
      const pRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: 'Original post body', visibility: 'public' });
      expect(pRes.status).toBe(201);
      postId = pRes.body.data.id;

      const julianEdit = await request(app)
        .put(`/api/v1/posts/${postId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: 'Tampered' });
      expect(julianEdit.status).toBe(403);

      const mayaEdit = await request(app)
        .put(`/api/v1/posts/${postId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: 'Edited post body' });
      expect(mayaEdit.status).toBe(200);
      expect(mayaEdit.body.data.body).toBe('Edited post body');
    });
  });
});
