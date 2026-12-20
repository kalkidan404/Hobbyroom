import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

describe('Stage 1: Auth, Users & Profiles (PostgreSQL)', () => {
  const app = createApp(['https://hobbyroom.vercel.app', 'http://localhost:5173']);

  it('registers, validates duplicates/inputs, logs in, refreshes token, and completes onboarding', async () => {
    if (!process.env.DATABASE_URL?.startsWith('postgres')) return;

    // 1. Invalid input returns 400 VALIDATION_ERROR
    const badReg = await request(app).post('/api/v1/auth/register').send({
      email: 'not-an-email',
      username: 'x',
      full_name: 'A',
      password: '123',
    });
    expect(badReg.status).toBe(400);
    expect(badReg.body.error.code).toBe('VALIDATION_ERROR');

    // 2. Valid registration returns 201 + tokens + user
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'tsmaker@example.com',
      username: 'tsmaker',
      full_name: 'TS Maker',
      password: 'StrongPassword1!',
    });
    expect(reg.status).toBe(201);
    const { access_token, refresh_token, user } = reg.body.data;
    expect(user.username).toBe('tsmaker');
    expect(user.onboarding_completed).toBe(false);

    // 3. Duplicate email returns 409 CONFLICT
    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'tsmaker@example.com',
      username: 'tsmaker2',
      full_name: 'TS Maker 2',
      password: 'StrongPassword1!',
    });
    expect(dup.status).toBe(409);

    // 4. Unauthenticated /me returns 401
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);

    // 5. Authenticated /me returns user
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${access_token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('tsmaker@example.com');

    // 6. Refresh token returns new access_token; access token rejected at /refresh
    expect(
      (
        await request(app)
          .post('/api/v1/auth/refresh')
          .set('Authorization', `Bearer ${access_token}`)
      ).status,
    ).toBe(401);

    const refRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Authorization', `Bearer ${refresh_token}`);
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.access_token).toBeTruthy();

    // 7. Onboarding updates profile, hobbies, communities, and follows
    const onbRes = await request(app)
      .post('/api/v1/auth/onboarding')
      .set('Authorization', `Bearer ${access_token}`)
      .send({
        bio: 'Testing TS backend',
        location: 'Berlin',
        hobby_ids: [1],
        community_ids: [1],
        follow_usernames: ['mayamakes'],
      });
    expect(onbRes.status).toBe(200);
    expect(onbRes.body.data.onboarding_completed).toBe(true);
    expect(onbRes.body.data.hobbies.length).toBe(1);
    expect(onbRes.body.data.communities.length).toBe(1);
  });

  it('logs in existing Flask-seeded Werkzeug scrypt user and handles password reset', async () => {
    if (!process.env.DATABASE_URL?.startsWith('postgres')) return;

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'maya@hobbyroom.app',
      password: 'Hobbyroom123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.username).toBe('mayamakes');

    // Forgot & reset password for tsmaker
    await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'tsmaker@example.com' });
    const updatedUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'tsmaker@example.com' },
    });
    expect(updatedUser.resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: updatedUser.resetToken,
      password: 'NewStrongPassword1!',
    });
    expect(resetRes.status).toBe(200);

    const newLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'tsmaker',
      password: 'NewStrongPassword1!',
    });
    expect(newLogin.status).toBe(200);
  });

  it('enforces profile privacy, excludes private Hobby Spaces, and supports follow/block', async () => {
    if (!process.env.DATABASE_URL?.startsWith('postgres')) return;

    const mayaLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'maya@hobbyroom.app',
      password: 'Hobbyroom123!',
    });
    const mayaToken = mayaLogin.body.data.access_token;

    const julianLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'julian@hobbyroom.app',
      password: 'Hobbyroom123!',
    });
    const julianToken = julianLogin.body.data.access_token;

    // Public profile of Maya excludes private Hobby Space ("Building Mechanical Keyboards")
    const mayaProfile = await request(app)
      .get('/api/v1/users/mayamakes')
      .set('Authorization', `Bearer ${julianToken}`);
    expect(mayaProfile.status).toBe(200);
    const spaceNames = mayaProfile.body.data.spaces.map((s: { name: string }) => s.name);
    expect(spaceNames).toContain('Watercolour Painting');
    expect(spaceNames).not.toContain('Building Mechanical Keyboards');

    // Update profile & hobbies
    const putProf = await request(app)
      .put('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ location: 'Portland, Oregon' });
    expect(putProf.status).toBe(200);
    expect(putProf.body.data.location).toBe('Portland, Oregon');

    // Private profile returns 403 to another user
    const tsmaker = await prisma.user.findUniqueOrThrow({ where: { username: 'tsmaker' } });
    await prisma.userProfile.update({
      where: { userId: tsmaker.id },
      data: { profileVisibility: 'private' },
    });
    const privRes = await request(app)
      .get('/api/v1/users/tsmaker')
      .set('Authorization', `Bearer ${julianToken}`);
    expect(privRes.status).toBe(403);

    // Block & unblock tsmaker
    const blk = await request(app)
      .post('/api/v1/users/tsmaker/block')
      .set('Authorization', `Bearer ${julianToken}`);
    expect(blk.status).toBe(200);

    const blkList = await request(app)
      .get('/api/v1/users/me/blocked')
      .set('Authorization', `Bearer ${julianToken}`);
    expect(blkList.status).toBe(200);
    expect(blkList.body.data.some((u: { username: string }) => u.username === 'tsmaker')).toBe(
      true,
    );

    const unblk = await request(app)
      .delete('/api/v1/users/tsmaker/block')
      .set('Authorization', `Bearer ${julianToken}`);
    expect(unblk.status).toBe(200);

    // User discovery list
    const disc = await request(app)
      .get('/api/v1/users?q=maya')
      .set('Authorization', `Bearer ${julianToken}`);
    expect(disc.status).toBe(200);
    expect(disc.body.data.some((u: { username: string }) => u.username === 'mayamakes')).toBe(
      true,
    );
  });
});
