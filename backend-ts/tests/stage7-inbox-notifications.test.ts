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

describe('Stage 7: Messaging & Notifications', () => {
  let mayaToken = '';
  let julianToken = '';
  let thirdToken = '';
  let mayaId = 0;
  let julianId = 0;
  let thirdId = 0;

  let convId = 0;
  let msgId = 0;

  beforeAll(async () => {
    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');

    const maya = await prisma.user.findUniqueOrThrow({ where: { email: 'maya@hobbyroom.app' } });
    const julian = await prisma.user.findUniqueOrThrow({ where: { email: 'julian@hobbyroom.app' } });
    mayaId = maya.id;
    julianId = julian.id;

    const reg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Third Inbox User',
      username: 'third_inbox_s7',
      email: 'third_s7@hobbyroom.app',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    thirdToken = reg.body.data.access_token;
    thirdId = reg.body.data.user.id;
  });

  afterAll(async () => {
    await prisma.blockedUser.deleteMany({
      where: { OR: [{ blockerId: julianId, blockedId: mayaId }] },
    });
    if (convId) {
      await prisma.conversation.deleteMany({ where: { id: convId } });
    }
    if (thirdId) {
      await prisma.user.deleteMany({ where: { id: thirdId } });
    }
    await prisma.$disconnect();
  });

  describe('Conversations & Direct Messaging', () => {
    it('starts or reuses a 1:1 conversation and prevents self-conversation', async () => {
      const selfRes = await request(app)
        .post('/api/v1/inbox/conversations')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ recipient_username: 'mayamakes' });
      expect(selfRes.status).toBe(400);

      const start1 = await request(app)
        .post('/api/v1/inbox/conversations')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ recipient_username: 'julianfilm' });
      expect([200, 201]).toContain(start1.status);
      convId = start1.body.data.id;
      expect(start1.body.data.participant.username).toBe('julianfilm');

      // Starting again returns the same existing conversation
      const start2 = await request(app)
        .post('/api/v1/inbox/conversations')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ recipient_username: 'julianfilm' });
      expect(start2.status).toBe(200);
      expect(start2.body.data.id).toBe(convId);
    });

    it('blocks non-members from viewing or sending messages to a conversation', async () => {
      const getConv = await request(app)
        .get(`/api/v1/inbox/conversations/${convId}`)
        .set('Authorization', `Bearer ${thirdToken}`);
      expect(getConv.status).toBe(403);

      const getMsgs = await request(app)
        .get(`/api/v1/inbox/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${thirdToken}`);
      expect(getMsgs.status).toBe(403);

      const sendMsg = await request(app)
        .post(`/api/v1/inbox/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${thirdToken}`)
        .send({ body: 'Snooping!' });
      expect(sendMsg.status).toBe(403);
    });

    it('sends, paginates, edits, deletes messages, and tracks accurate unread counts', async () => {
      const emptyRes = await request(app)
        .post(`/api/v1/inbox/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: '   ' });
      expect(emptyRes.status).toBe(400);

      const send1 = await request(app)
        .post(`/api/v1/inbox/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: 'Hey Julian, love your 35mm scans!' });
      expect(send1.status).toBe(201);
      msgId = send1.body.data.id;

      // Julian sees unread_count >= 1
      const julianConvsBefore = await request(app)
        .get('/api/v1/inbox/conversations')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianConvsBefore.status).toBe(200);
      const targetConvBefore = julianConvsBefore.body.data.find(
        (c: { id: number }) => c.id === convId,
      );
      expect(targetConvBefore.unread_count).toBeGreaterThanOrEqual(1);

      // Julian cannot edit or delete Maya's message
      const badEdit = await request(app)
        .put(`/api/v1/inbox/messages/${msgId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ body: 'Tampered' });
      expect(badEdit.status).toBe(403);

      const badDel = await request(app)
        .delete(`/api/v1/inbox/messages/${msgId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(badDel.status).toBe(403);

      // Maya edits her message
      const goodEdit = await request(app)
        .put(`/api/v1/inbox/messages/${msgId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: 'Hey Julian, love your 35mm film scans!' });
      expect(goodEdit.status).toBe(200);
      expect(goodEdit.body.data.body).toBe('Hey Julian, love your 35mm film scans!');

      // Julian reads messages with pagination -> marks conversation read
      const julianMsgs = await request(app)
        .get(`/api/v1/inbox/conversations/${convId}/messages?page=1&per_page=10`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianMsgs.status).toBe(200);
      expect(julianMsgs.body.meta.per_page).toBe(10);
      expect(julianMsgs.body.data.some((m: { id: number }) => m.id === msgId)).toBe(true);

      // Unread count is now 0 for Julian
      const julianConvsAfter = await request(app)
        .get('/api/v1/inbox/conversations')
        .set('Authorization', `Bearer ${julianToken}`);
      const targetConvAfter = julianConvsAfter.body.data.find(
        (c: { id: number }) => c.id === convId,
      );
      expect(targetConvAfter.unread_count).toBe(0);

      // Maya deletes her message
      const delRes = await request(app)
        .delete(`/api/v1/inbox/messages/${msgId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delRes.status).toBe(200);
    });

    it('enforces blocked-user restrictions on messaging', async () => {
      await request(app)
        .post('/api/v1/users/mayamakes/block')
        .set('Authorization', `Bearer ${julianToken}`);

      const sendBlocked = await request(app)
        .post(`/api/v1/inbox/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ body: 'Blocked?' });
      expect(sendBlocked.status).toBe(403);

      const startBlocked = await request(app)
        .post('/api/v1/inbox/conversations')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ recipient_username: 'julianfilm' });
      expect(startBlocked.status).toBe(403);
    });
  });

  describe('Notifications & Privacy', () => {
    it('lists notifications, enforces ownership, marks read individually and all, and hides private targets', async () => {
      // Create a private record owned by Maya and a notification pointing to it for Julian
      const privSpace = await prisma.hobbySpace.create({
        data: {
          userId: mayaId,
          name: 'Private Notif Space',
          slug: 'priv-notif-s7',
          visibility: 'private',
          startedAt: new Date(),
        },
      });
      const privRec = await prisma.hobbyRecord.create({
        data: {
          hobbySpaceId: privSpace.id,
          userId: mayaId,
          title: 'Secret Notif Record',
          visibility: 'private',
          activityDate: new Date(),
        },
      });
      const hiddenNotif = await prisma.notification.create({
        data: {
          recipientId: julianId,
          actorId: mayaId,
          notificationType: 'comment',
          entityType: 'record',
          entityId: privRec.id,
          summary: 'Secret record notification',
        },
      });

      const listRes = await request(app)
        .get('/api/v1/notifications?filter=all')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(listRes.status).toBe(200);
      expect(typeof listRes.body.data.unread_count).toBe('number');
      // Private record notification must NOT be exposed
      expect(
        listRes.body.data.items.some((n: { id: number }) => n.id === hiddenNotif.id),
      ).toBe(false);

      // Find the message notification created earlier for Julian
      const msgNotif = listRes.body.data.items.find(
        (n: { notification_type: string; entity_id: number }) =>
          n.notification_type === 'message' && n.entity_id === convId,
      );
      expect(msgNotif).toBeDefined();

      // Another user cannot mark Julian's notification read or delete it
      const badRead = await request(app)
        .post(`/api/v1/notifications/${msgNotif.id}/read`)
        .set('Authorization', `Bearer ${thirdToken}`);
      expect(badRead.status).toBe(404);

      const badDel = await request(app)
        .delete(`/api/v1/notifications/${msgNotif.id}`)
        .set('Authorization', `Bearer ${thirdToken}`);
      expect(badDel.status).toBe(404);

      // Julian marks individual notification read
      const readOne = await request(app)
        .post(`/api/v1/notifications/${msgNotif.id}/read`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(readOne.status).toBe(200);
      expect(readOne.body.data.is_read).toBe(true);

      // Mark all read
      const readAll = await request(app)
        .post('/api/v1/notifications/read-all')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(readAll.status).toBe(200);

      const unreadRes = await request(app)
        .get('/api/v1/notifications/unread-count')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(unreadRes.status).toBe(200);
      expect(unreadRes.body.data.unread_count).toBe(0);

      // Julian deletes his notification
      const delOne = await request(app)
        .delete(`/api/v1/notifications/${msgNotif.id}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(delOne.status).toBe(200);

      await prisma.notification.deleteMany({ where: { id: hiddenNotif.id } });
      await prisma.hobbyRecord.deleteMany({ where: { id: privRec.id } });
      await prisma.hobbySpace.deleteMany({ where: { id: privSpace.id } });
    });
  });
});
