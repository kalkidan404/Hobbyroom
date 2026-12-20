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

describe('Stage 3: Public Discovery, Hobbies, Categories & Search', () => {
  let mayaToken = '';
  let julianToken = '';
  let privateUserToken = '';
  let mayaId = 0;
  let julianId = 0;
  let privateUserId = 0;

  let publicSpaceId = 0;
  let privateSpaceId = 0;
  let publicRecordId = 0;
  let secretTagRecordId = 0;
  let publicProjectId = 0;
  let privateProjectId = 0;

  beforeAll(async () => {
    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');

    const maya = await prisma.user.findUnique({ where: { email: 'maya@hobbyroom.app' } });
    const julian = await prisma.user.findUnique({ where: { email: 'julian@hobbyroom.app' } });
    mayaId = maya!.id;
    julianId = julian!.id;

    // Register a user with a private profile for privacy discovery tests
    const reg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Hidden Explorer',
      username: 'hidden_explorer_s3',
      email: 'hidden_s3@hobbyroom.app',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    privateUserToken = reg.body.data.access_token;
    privateUserId = reg.body.data.user.id;

    await request(app)
      .put('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${privateUserToken}`)
      .send({ profile_visibility: 'private', bio: 'UniqueHiddenBioToken' });

    // Create Maya's public & private spaces, projects, and records for search/discovery
    const pubSpace = await request(app)
      .post('/api/v1/spaces')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        name: 'Celadon Ceramic Glazes',
        description: 'Experimenting with wood-ash glazes and stoneware.',
        visibility: 'public',
      });
    expect(pubSpace.status).toBe(201);
    publicSpaceId = pubSpace.body.data.id;

    const privSpace = await request(app)
      .post('/api/v1/spaces')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        name: 'ConfidentialKilnLog',
        description: 'Private firing experiments.',
        visibility: 'private',
      });
    expect(privSpace.status).toBe(201);
    privateSpaceId = privSpace.body.data.id;

    const pubProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        hobby_space_id: publicSpaceId,
        title: 'Matcha Bowl Quartet',
        description: 'Four chawan bowls with iron slip.',
        visibility: 'public',
      });
    expect(pubProj.status).toBe(201);
    publicProjectId = pubProj.body.data.id;

    const privProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        hobby_space_id: publicSpaceId,
        title: 'ConfidentialPorcelainGift',
        description: 'Secret gift project.',
        visibility: 'private',
      });
    expect(privProj.status).toBe(201);
    privateProjectId = privProj.body.data.id;

    const pubRec = await request(app)
      .post('/api/v1/records')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        hobby_space_id: publicSpaceId,
        project_id: publicProjectId,
        title: 'Cone 10 Reduction Test',
        notes: 'Beautiful jade pooling inside the foot ring.',
        visibility: 'public',
        tags: ['Stoneware', 'WoodAshGlaze'],
      });
    expect(pubRec.status).toBe(201);
    publicRecordId = pubRec.body.data.id;

    // Public record inside a PRIVATE space — must never appear in discovery/search
    const leakRec = await request(app)
      .post('/api/v1/records')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        hobby_space_id: privateSpaceId,
        title: 'ConfidentialKilnRecord',
        notes: 'Should never appear in public search.',
        visibility: 'public',
        tags: ['ConfidentialTagXYZ'],
      });
    expect(leakRec.status).toBe(201);
    secretTagRecordId = leakRec.body.data.id;
  });

  afterAll(async () => {
    await prisma.blockedUser.deleteMany({
      where: { OR: [{ blockerId: julianId, blockedId: mayaId }] },
    });
    if (publicRecordId || secretTagRecordId) {
      await prisma.hobbyRecord.deleteMany({
        where: { id: { in: [publicRecordId, secretTagRecordId].filter(Boolean) } },
      });
    }
    if (publicProjectId || privateProjectId) {
      await prisma.project.deleteMany({
        where: { id: { in: [publicProjectId, privateProjectId].filter(Boolean) } },
      });
    }
    if (publicSpaceId || privateSpaceId) {
      await prisma.hobbySpace.deleteMany({
        where: { id: { in: [publicSpaceId, privateSpaceId].filter(Boolean) } },
      });
    }
    if (privateUserId) {
      await prisma.user.deleteMany({ where: { id: privateUserId } });
    }
    await prisma.$disconnect();
  });

  describe('Categories & Hobbies', () => {
    it('lists categories with hobby_count and retrieves category details by slug', async () => {
      const listRes = await request(app).get('/api/v1/categories');
      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body.data)).toBe(true);
      expect(listRes.body.data.length).toBeGreaterThan(0);

      const firstSlug = listRes.body.data[0].slug as string;
      expect(listRes.body.data[0].hobby_count).toBeTypeOf('number');

      const detailRes = await request(app).get(`/api/v1/categories/${firstSlug}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.slug).toBe(firstSlug);
      expect(Array.isArray(detailRes.body.data.hobbies)).toBe(true);
      expect(Array.isArray(detailRes.body.data.communities)).toBe(true);

      const missingRes = await request(app).get('/api/v1/categories/non-existent-category-xyz');
      expect(missingRes.status).toBe(404);
    });

    it('lists, filters by category, searches hobbies, and retrieves hobby details', async () => {
      const allRes = await request(app).get('/api/v1/hobbies');
      expect(allRes.status).toBe(200);
      expect(allRes.body.data.length).toBeGreaterThan(0);

      const firstHobby = allRes.body.data[0];
      const byCat = await request(app).get(`/api/v1/hobbies?category=${firstHobby.category_slug}`);
      expect(byCat.status).toBe(200);
      expect(
        byCat.body.data.every(
          (h: { category_slug: string }) => h.category_slug === firstHobby.category_slug,
        ),
      ).toBe(true);

      const byQuery = await request(app).get(
        `/api/v1/hobbies?q=${encodeURIComponent(firstHobby.name.slice(0, 4))}`,
      );
      expect(byQuery.status).toBe(200);
      expect(byQuery.body.data.some((h: { id: number }) => h.id === firstHobby.id)).toBe(true);

      const detailRes = await request(app).get(`/api/v1/hobbies/${firstHobby.slug}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.slug).toBe(firstHobby.slug);
      expect(Array.isArray(detailRes.body.data.communities)).toBe(true);

      const missingRes = await request(app).get('/api/v1/hobbies/no-such-hobby-xyz');
      expect(missingRes.status).toBe(404);
    });
  });

  describe('Homepage & Explore API Compatibility + Search', () => {
    it('supports all homepage and explore discovery queries with pagination meta', async () => {
      const [cats, hobbies, records, spaces, projects, users] = await Promise.all([
        request(app).get('/api/v1/categories'),
        request(app).get('/api/v1/hobbies'),
        request(app).get('/api/v1/records?scope=public&per_page=6'),
        request(app).get('/api/v1/spaces/public?per_page=4'),
        request(app).get('/api/v1/projects?scope=public&per_page=6'),
        request(app).get('/api/v1/users?tab=suggested&per_page=4'),
      ]);

      expect(cats.status).toBe(200);
      expect(hobbies.status).toBe(200);
      expect(records.status).toBe(200);
      expect(records.body.meta.per_page).toBe(6);
      expect(spaces.status).toBe(200);
      expect(spaces.body.meta.per_page).toBe(4);
      expect(projects.status).toBe(200);
      expect(projects.body.meta.per_page).toBe(6);
      expect(users.status).toBe(200);
      expect(users.body.meta.per_page).toBe(4);
    });

    it('searches spaces, projects, records (including by tag), and creators', async () => {
      const spaceSearch = await request(app).get('/api/v1/spaces/public?q=Celadon');
      expect(spaceSearch.status).toBe(200);
      expect(spaceSearch.body.data.some((s: { id: number }) => s.id === publicSpaceId)).toBe(true);

      const projectSearch = await request(app).get('/api/v1/projects?scope=public&q=chawan');
      expect(projectSearch.status).toBe(200);
      expect(projectSearch.body.data.some((p: { id: number }) => p.id === publicProjectId)).toBe(true);

      const recordTagSearch = await request(app).get('/api/v1/records?scope=public&q=WoodAshGlaze');
      expect(recordTagSearch.status).toBe(200);
      expect(recordTagSearch.body.data.some((r: { id: number }) => r.id === publicRecordId)).toBe(true);

      const userSearch = await request(app).get('/api/v1/users?q=mayamakes');
      expect(userSearch.status).toBe(200);
      expect(userSearch.body.data.some((u: { username: string }) => u.username === 'mayamakes')).toBe(
        true,
      );

      const globalSearch = await request(app).get('/api/v1/search?q=Celadon');
      expect(globalSearch.status).toBe(200);
      expect(globalSearch.body.data.spaces.some((s: { id: number }) => s.id === publicSpaceId)).toBe(
        true,
      );
    });
  });

  describe('Privacy, Blocked Users & Direct-ID Consistency', () => {
    it('excludes private spaces, private projects, private-space records, and private profiles from discovery and search', async () => {
      const [privSpaceSearch, privProjSearch, leakRecSearch, privUserSearch, globalLeakSearch] =
        await Promise.all([
          request(app).get('/api/v1/spaces/public?q=ConfidentialKilnLog'),
          request(app).get('/api/v1/projects?scope=public&q=ConfidentialPorcelainGift'),
          request(app).get('/api/v1/records?scope=public&q=ConfidentialKilnRecord'),
          request(app).get('/api/v1/users?q=UniqueHiddenBioToken'),
          request(app).get('/api/v1/search?q=Confidential'),
        ]);

      expect(privSpaceSearch.body.data).toHaveLength(0);
      expect(privProjSearch.body.data).toHaveLength(0);
      expect(leakRecSearch.body.data).toHaveLength(0);
      expect(privUserSearch.body.data).toHaveLength(0);

      expect(globalLeakSearch.status).toBe(200);
      expect(globalLeakSearch.body.data.spaces).toHaveLength(0);
      expect(globalLeakSearch.body.data.projects).toHaveLength(0);
      expect(globalLeakSearch.body.data.records).toHaveLength(0);

      // Direct-ID consistency: non-owner gets 403 on all three
      const [directSpace, directProj, directRec] = await Promise.all([
        request(app)
          .get(`/api/v1/spaces/${privateSpaceId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .get(`/api/v1/projects/${privateProjectId}`)
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .get(`/api/v1/records/${secretTagRecordId}`)
          .set('Authorization', `Bearer ${julianToken}`),
      ]);

      expect(directSpace.status).toBe(403);
      expect(directProj.status).toBe(403);
      expect(directRec.status).toBe(403);
    });

    it('excludes blocked users content from public discovery and search', async () => {
      // Julian blocks Maya
      const blockRes = await request(app)
        .post('/api/v1/users/mayamakes/block')
        .set('Authorization', `Bearer ${julianToken}`);
      expect(blockRes.status).toBe(200);

      const [spacesRes, recordsRes, projectsRes, usersRes, searchRes] = await Promise.all([
        request(app)
          .get('/api/v1/spaces/public?q=Celadon')
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .get('/api/v1/records?scope=public&q=Reduction')
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .get('/api/v1/projects?scope=public&q=Matcha')
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .get('/api/v1/users?q=mayamakes')
          .set('Authorization', `Bearer ${julianToken}`),
        request(app)
          .get('/api/v1/search?q=Celadon')
          .set('Authorization', `Bearer ${julianToken}`),
      ]);

      expect(spacesRes.body.data.some((s: { id: number }) => s.id === publicSpaceId)).toBe(false);
      expect(recordsRes.body.data.some((r: { id: number }) => r.id === publicRecordId)).toBe(false);
      expect(projectsRes.body.data.some((p: { id: number }) => p.id === publicProjectId)).toBe(false);
      expect(usersRes.body.data.some((u: { id: number }) => u.id === mayaId)).toBe(false);
      expect(searchRes.body.data.spaces.some((s: { id: number }) => s.id === publicSpaceId)).toBe(
        false,
      );
    });
  });
});
