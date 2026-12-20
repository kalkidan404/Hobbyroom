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

describe('Stage 5: Likes, Comments, Follows & Saves', () => {
  let mayaToken = '';
  let julianToken = '';
  let thirdToken = '';
  let mayaId = 0;
  let julianId = 0;
  let thirdId = 0;

  let publicSpaceId = 0;
  let publicRecordId = 0;
  let privateRecordId = 0;
  let publicPostId = 0;
  let privatePostId = 0;
  let resourceId = 0;
  let challengeId = 0;

  beforeAll(async () => {
    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');

    const maya = await prisma.user.findUniqueOrThrow({ where: { email: 'maya@hobbyroom.app' } });
    const julian = await prisma.user.findUniqueOrThrow({ where: { email: 'julian@hobbyroom.app' } });
    mayaId = maya.id;
    julianId = julian.id;

    const thirdReg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Third Tester',
      username: 'third_tester_s5',
      email: 'third_s5@hobbyroom.app',
      password: 'Password123!',
    });
    expect(thirdReg.status).toBe(201);
    thirdToken = thirdReg.body.data.access_token;
    thirdId = thirdReg.body.data.user.id;

    const spaceRes = await request(app)
      .post('/api/v1/spaces')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ name: 'Stage 5 Printmaking', visibility: 'public' });
    expect(spaceRes.status).toBe(201);
    publicSpaceId = spaceRes.body.data.id;

    const pubRecRes = await request(app)
      .post('/api/v1/records')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        hobby_space_id: publicSpaceId,
        title: 'Linocut Test Print',
        notes: 'Carved soft-cut block.',
        visibility: 'public',
      });
    expect(pubRecRes.status).toBe(201);
    publicRecordId = pubRecRes.body.data.id;

    const privRecRes = await request(app)
      .post('/api/v1/records')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        hobby_space_id: publicSpaceId,
        title: 'Private Print Notes',
        notes: 'Do not share.',
        visibility: 'private',
      });
    expect(privRecRes.status).toBe(201);
    privateRecordId = privRecRes.body.data.id;

    const pubPostRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        title: 'Stage 5 Public Post',
        body: 'Sharing my first linocut.',
        visibility: 'public',
      });
    expect(pubPostRes.status).toBe(201);
    publicPostId = pubPostRes.body.data.id;

    const privPostRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        title: 'Stage 5 Private Post',
        body: 'Draft only for me.',
        visibility: 'private',
      });
    expect(privPostRes.status).toBe(201);
    privatePostId = privPostRes.body.data.id;

    const seededRes = await prisma.resource.findFirst();
    if (seededRes) {
      resourceId = seededRes.id;
    } else {
      const firstHobby = await prisma.hobby.findFirstOrThrow();
      const createdRes = await prisma.resource.create({
        data: {
          authorId: mayaId,
          hobbyId: firstHobby.id,
          title: 'Stage 5 Guide',
          description: 'Printmaking guide',
          resourceType: 'article',
          externalUrl: 'https://example.com/guide',
        },
      });
      resourceId = createdRes.id;
    }

    const seededChal = await prisma.challenge.findFirst();
    if (seededChal) {
      challengeId = seededChal.id;
    } else {
      const createdChal = await prisma.challenge.create({
        data: {
          slug: 'stage-5-challenge',
          title: 'Stage 5 Challenge',
          description: 'Make one print a week',
          startDate: new Date('2026-01-01'),
          endDate: new Date('2027-01-01'),
        },
      });
      challengeId = createdChal.id;
    }
  });

  afterAll(async () => {
    await prisma.blockedUser.deleteMany({
      where: {
        OR: [
          { blockerId: julianId, blockedId: thirdId },
          { blockerId: thirdId, blockedId: mayaId },
        ],
      },
    });
    await prisma.follow.deleteMany({
      where: {
        OR: [
          { followerId: julianId, followingId: mayaId },
          { followerId: thirdId, followingId: mayaId },
        ],
      },
    });
    await prisma.hobbyRecord.deleteMany({
      where: { id: { in: [publicRecordId, privateRecordId].filter(Boolean) } },
    });
    await prisma.hobbySpace.deleteMany({ where: { id: publicSpaceId } });
    await prisma.post.deleteMany({
      where: { id: { in: [publicPostId, privatePostId].filter(Boolean) } },
    });
    if (thirdId) {
      await prisma.user.deleteMany({ where: { id: thirdId } });
    }
    await prisma.$disconnect();
  });

  describe('Follows & Follower Lists', () => {
    it('supports follow/unfollow, duplicate & self-follow prevention, follower lists, and notifications', async () => {
      // Ensure clean state before testing fresh follow & notification
      await request(app)
        .delete('/api/v1/users/mayamakes/follow')
        .set('Authorization', `Bearer ${julianToken}`);

      const selfFollow = await request(app)
        .post('/api/v1/users/mayamakes/follow')
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(selfFollow.status).toBe(400);

      const follow1 = await request(app)
        .post('/api/v1/users/mayamakes/follow')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(follow1.status).toBe(200);
      expect(follow1.body.data.is_following).toBe(true);

      // Duplicate follow is idempotent
      const follow2 = await request(app)
        .post('/api/v1/users/mayamakes/follow')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(follow2.status).toBe(200);

      const notif = await prisma.notification.findFirst({
        where: { recipientId: mayaId, actorId: julianId, notificationType: 'follow' },
      });
      expect(notif).not.toBeNull();

      const followersRes = await request(app)
        .get('/api/v1/users/mayamakes/followers')
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(followersRes.status).toBe(200);
      expect(followersRes.body.data.some((u: { id: number }) => u.id === julianId)).toBe(true);

      const followingRes = await request(app)
        .get('/api/v1/users/julianfilm/following')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(followingRes.status).toBe(200);
      expect(followingRes.body.data.some((u: { id: number }) => u.id === mayaId)).toBe(true);

      const unfollow = await request(app)
        .delete('/api/v1/users/mayamakes/follow')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(unfollow.status).toBe(200);
      expect(unfollow.body.data.is_following).toBe(false);
    });

    it('enforces blocked-user and private-profile restrictions on follows and follower lists', async () => {
      await request(app)
        .put('/api/v1/users/me/profile')
        .set('Authorization', `Bearer ${thirdToken}`)
        .send({ profile_visibility: 'private' });

      const privFollowers = await request(app)
        .get('/api/v1/users/third_tester_s5/followers')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(privFollowers.status).toBe(403);

      // Julian blocks third user -> cannot follow
      await request(app)
        .post('/api/v1/users/third_tester_s5/block')
        .set('Authorization', `Bearer ${julianToken}`);

      const blockedFollow = await request(app)
        .post('/api/v1/users/third_tester_s5/follow')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(blockedFollow.status).toBe(403);
    });
  });

  describe('Likes & Reactions (Records & Posts)', () => {
    it('supports record likes, duplicate prevention, unlike, notifications, and private record rejection', async () => {
      const like1 = await request(app)
        .post(`/api/v1/records/${publicRecordId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(like1.status).toBe(200);
      expect(like1.body.data.liked_by_me).toBe(true);
      expect(like1.body.data.like_count).toBe(1);

      const like2 = await request(app)
        .post(`/api/v1/records/${publicRecordId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(like2.status).toBe(200);
      expect(like2.body.data.like_count).toBe(1);

      const notif = await prisma.notification.findFirst({
        where: { recipientId: mayaId, actorId: julianId, entityType: 'record', entityId: publicRecordId },
      });
      expect(notif).not.toBeNull();

      const unlike = await request(app)
        .delete(`/api/v1/records/${publicRecordId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(unlike.status).toBe(200);
      expect(unlike.body.data.liked_by_me).toBe(false);
      expect(unlike.body.data.like_count).toBe(0);

      // Cannot like a private record owned by another user
      const privLike = await request(app)
        .post(`/api/v1/records/${privateRecordId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(privLike.status).toBe(404);
    });

    it('supports post reactions, duplicate prevention, unlike, and private post rejection', async () => {
      const react1 = await request(app)
        .post(`/api/v1/posts/${publicPostId}/like`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ reaction_type: 'celebrate' });
      expect(react1.status).toBe(200);
      expect(react1.body.data.liked_by_me).toBe(true);
      expect(react1.body.data.like_count).toBe(1);

      const react2 = await request(app)
        .post(`/api/v1/posts/${publicPostId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(react2.status).toBe(200);
      expect(react2.body.data.like_count).toBe(1);

      const unreact = await request(app)
        .delete(`/api/v1/posts/${publicPostId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(unreact.status).toBe(200);
      expect(unreact.body.data.liked_by_me).toBe(false);
      expect(unreact.body.data.like_count).toBe(0);

      const privReact = await request(app)
        .post(`/api/v1/posts/${privatePostId}/like`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(privReact.status).toBe(404);
    });
  });

  describe('Comments & Replies (Records & Posts)', () => {
    it('supports record comments, nested replies, editing, authorization, deletion, and privacy', async () => {
      const emptyRes = await request(app)
        .post(`/api/v1/records/${publicRecordId}/comments`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: '   ' });
      expect(emptyRes.status).toBe(400);

      const c1 = await request(app)
        .post(`/api/v1/records/${publicRecordId}/comments`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: 'Clean carving lines!' });
      expect(c1.status).toBe(201);
      const commentId = c1.body.data.id as number;

      const reply = await request(app)
        .post(`/api/v1/records/${publicRecordId}/comments`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: 'Thanks Julian!', parent_id: commentId });
      expect(reply.status).toBe(201);
      expect(reply.body.data.parent_id).toBe(commentId);

      // Non-author cannot edit Julian's comment
      const badEdit = await request(app)
        .put(`/api/v1/records/comments/${commentId}`)
        .set('Authorization', `Bearer ${thirdToken}`)
        .send({ body: 'Hijacked' });
      expect(badEdit.status).toBe(403);

      // Author Julian edits his comment
      const goodEdit = await request(app)
        .put(`/api/v1/records/comments/${commentId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: 'Very clean carving lines!' });
      expect(goodEdit.status).toBe(200);
      expect(goodEdit.body.data.body).toBe('Very clean carving lines!');

      const listRes = await request(app).get(`/api/v1/records/${publicRecordId}/comments`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.length).toBe(1);
      expect(listRes.body.data[0].replies.length).toBe(1);

      // Private record comments are inaccessible
      const privComments = await request(app)
        .get(`/api/v1/records/${privateRecordId}/comments`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(privComments.status).toBe(404);

      // Delete comment
      const delRes = await request(app)
        .delete(`/api/v1/records/comments/${commentId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(delRes.status).toBe(200);

      const afterDel = await request(app).get(`/api/v1/records/${publicRecordId}/comments`);
      expect(afterDel.body.data.length).toBe(0);
    });

    it('supports post comments, replies, editing, and authorization', async () => {
      const c1 = await request(app)
        .post(`/api/v1/posts/${publicPostId}/comments`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: 'Great post!' });
      expect(c1.status).toBe(201);
      const commentId = c1.body.data.id as number;

      const editRes = await request(app)
        .put(`/api/v1/posts/comments/${commentId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: 'Updated post comment!' });
      expect(editRes.status).toBe(200);
      expect(editRes.body.data.body).toBe('Updated post comment!');

      const badDel = await request(app)
        .delete(`/api/v1/posts/comments/${commentId}`)
        .set('Authorization', `Bearer ${thirdToken}`);
      expect(badDel.status).toBe(403);

      const delRes = await request(app)
        .delete(`/api/v1/posts/comments/${commentId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(delRes.status).toBe(200);
    });
  });

  describe('Saved Content & Privacy Recheck', () => {
    it('saves and unsaves records, posts, resources, and challenges with duplicate prevention and privacy recheck', async () => {
      const [sRec1, sRec2, sPost, sRes, sChal] = await Promise.all([
        request(app)
          .post(`/api/v1/saved/records/${publicRecordId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .post(`/api/v1/saved/records/${publicRecordId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .post(`/api/v1/saved/posts/${publicPostId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .post(`/api/v1/saved/resources/${resourceId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .post(`/api/v1/saved/challenges/${challengeId}`)
          .set('Authorization', `Bearer ${julianToken}`),
      ]);

      expect(sRec1.status).toBe(200);
      expect(sRec2.status).toBe(200);
      expect(sPost.status).toBe(200);
      expect(sRes.status).toBe(200);
      expect(sChal.status).toBe(200);

      // Cannot save private record
      const sPrivRec = await request(app)
        .post(`/api/v1/saved/records/${privateRecordId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(sPrivRec.status).toBe(404);

      const savedRecs = await request(app)
        .get('/api/v1/saved?tab=records')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedRecs.status).toBe(200);
      expect(savedRecs.body.data.filter((r: { id: number }) => r.id === publicRecordId)).toHaveLength(1);

      const savedPosts = await request(app)
        .get('/api/v1/saved?tab=posts')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedPosts.body.data.some((p: { id: number }) => p.id === publicPostId)).toBe(true);

      const savedResources = await request(app)
        .get('/api/v1/saved?tab=resources')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedResources.body.data.some((r: { id: number }) => r.id === resourceId)).toBe(true);

      const savedChallenges = await request(app)
        .get('/api/v1/saved?tab=challenges')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedChallenges.body.data.some((c: { id: number }) => c.id === challengeId)).toBe(true);

      // Maya turns publicRecordId private -> Julian's saved list must NOT expose it anymore!
      const makePrivate = await request(app)
        .put(`/api/v1/records/${publicRecordId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ visibility: 'private' });
      expect(makePrivate.status).toBe(200);

      const savedRecsAfter = await request(app)
        .get('/api/v1/saved?tab=records')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(savedRecsAfter.status).toBe(200);
      expect(savedRecsAfter.body.data.some((r: { id: number }) => r.id === publicRecordId)).toBe(false);

      // Cleanup unsaves
      await Promise.all([
        request(app)
          .delete(`/api/v1/saved/records/${publicRecordId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .delete(`/api/v1/saved/posts/${publicPostId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .delete(`/api/v1/saved/resources/${resourceId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .delete(`/api/v1/saved/challenges/${challengeId}`)
          .set('Authorization', `Bearer ${julianToken}`),
      ]);
    });
  });
});
