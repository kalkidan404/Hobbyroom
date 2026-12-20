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

describe('Stage 2: Hobby Spaces, Records, Projects & Custom Tags', () => {
  let mayaToken = '';
  let julianToken = '';

  const createdSpaceIds: number[] = [];
  const createdProjectIds: number[] = [];
  const createdRecordIds: number[] = [];

  beforeAll(async () => {
    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');
  });

  afterAll(async () => {
    if (createdRecordIds.length > 0) {
      await prisma.hobbyRecord.deleteMany({ where: { id: { in: createdRecordIds } } });
    }
    if (createdProjectIds.length > 0) {
      await prisma.project.deleteMany({ where: { id: { in: createdProjectIds } } });
    }
    if (createdSpaceIds.length > 0) {
      await prisma.hobbySpace.deleteMany({ where: { id: { in: createdSpaceIds } } });
    }
    await prisma.$disconnect();
  });

  describe('Hobby Spaces CRUD & Visibility', () => {
    it('allows creating a custom Hobby Space with private, followers, or public visibility', async () => {
      const res = await request(app)
        .post('/api/v1/spaces')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          name: 'Custom Botanical Sketching',
          description: 'Ink and wash botanical studies.',
          visibility: 'private',
          cover_url: 'https://example.com/botanical.jpg',
        });

      expect(res.status).toBe(201);
      const space = res.body.data;
      expect(space.name).toBe('Custom Botanical Sketching');
      expect(space.visibility).toBe('private');
      expect(space.is_owner).toBe(true);
      expect(space.cover_url).toBe('https://example.com/botanical.jpg');
      createdSpaceIds.push(space.id);
    });

    it('rejects invalid visibility or missing name with 400', async () => {
      const res = await request(app)
        .post('/api/v1/spaces')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ name: '', visibility: 'invalid_vis' });

      expect(res.status).toBe(400);
      expect(res.body.error?.code).toBeDefined();
    });

    it('lists owner spaces with visibility filter and excludes private spaces from /spaces/public', async () => {
      const mineRes = await request(app)
        .get('/api/v1/spaces?visibility=private')
        .set('Authorization', `Bearer ${mayaToken}`);

      expect(mineRes.status).toBe(200);
      expect(Array.isArray(mineRes.body.data)).toBe(true);
      expect(mineRes.body.data.every((s: { visibility: string }) => s.visibility === 'private')).toBe(true);

      const publicRes = await request(app).get('/api/v1/spaces/public?per_page=50');
      expect(publicRes.status).toBe(200);
      const publicIds = publicRes.body.data.map((s: { id: number }) => s.id);
      // Seeded private space id=2 ("Building Mechanical Keyboards") & newly created private space must be excluded
      expect(publicIds).not.toContain(2);
      for (const id of createdSpaceIds) {
        expect(publicIds).not.toContain(id);
      }
    });

    it('blocks non-owners from reading, editing, or deleting a private Hobby Space', async () => {
      const privateSpaceId = createdSpaceIds[0];

      const getRes = await request(app)
        .get(`/api/v1/spaces/${privateSpaceId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(getRes.status).toBe(403);

      const anonGetRes = await request(app).get(`/api/v1/spaces/${privateSpaceId}`);
      expect(anonGetRes.status).toBe(403);

      const putRes = await request(app)
        .put(`/api/v1/spaces/${privateSpaceId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ name: 'Hijacked Space' });
      expect(putRes.status).toBe(403);

      const delRes = await request(app)
        .delete(`/api/v1/spaces/${privateSpaceId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(delRes.status).toBe(403);
    });

    it('allows owner to update Hobby Space visibility and details', async () => {
      const spaceId = createdSpaceIds[0];
      const putRes = await request(app)
        .put(`/api/v1/spaces/${spaceId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          description: 'Updated botanical journal.',
          visibility: 'followers',
        });

      expect(putRes.status).toBe(200);
      expect(putRes.body.data.visibility).toBe('followers');
      expect(putRes.body.data.description).toBe('Updated botanical journal.');

      // Revert back to private for downstream parent-space privacy tests
      const revertRes = await request(app)
        .put(`/api/v1/spaces/${spaceId}`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ visibility: 'private' });
      expect(revertRes.status).toBe(200);
    });
  });

  describe('Projects CRUD, Ownership & Privacy', () => {
    it('creates public and private projects inside a Hobby Space and enforces ownership', async () => {
      const publicSpaceId = 1; // Maya's seeded public space

      const createPub = await request(app)
        .post('/api/v1/projects')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: publicSpaceId,
          title: 'Autumn Leaves Series',
          description: 'Five watercolour studies of autumn foliage.',
          visibility: 'public',
          cover_image: 'https://example.com/autumn.jpg',
        });
      expect(createPub.status).toBe(201);
      expect(createPub.body.data.visibility).toBe('public');
      createdProjectIds.push(createPub.body.data.id);

      const createPriv = await request(app)
        .post('/api/v1/projects')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: publicSpaceId,
          title: 'Secret Gift Painting',
          description: 'Private birthday gift.',
          visibility: 'private',
        });
      expect(createPriv.status).toBe(201);
      expect(createPriv.body.data.visibility).toBe('private');
      createdProjectIds.push(createPriv.body.data.id);

      // Julian cannot create a project in Maya's space
      const forbiddenCreate = await request(app)
        .post('/api/v1/projects')
        .set('Authorization', `Bearer ${julianToken}`)
        .send({
          hobby_space_id: publicSpaceId,
          title: 'Unauthorized Project',
          visibility: 'public',
        });
      expect(forbiddenCreate.status).toBe(403);

      // Julian cannot read Maya's private project even though parent space is public
      const privId = createPriv.body.data.id;
      const julianGetPriv = await request(app)
        .get(`/api/v1/projects/${privId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianGetPriv.status).toBe(403);

      // Julian can read Maya's public project
      const pubId = createPub.body.data.id;
      const julianGetPub = await request(app)
        .get(`/api/v1/projects/${pubId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianGetPub.status).toBe(200);

      // Julian cannot edit or delete Maya's public project
      const julianEdit = await request(app)
        .put(`/api/v1/projects/${pubId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ title: 'Stolen' });
      expect(julianEdit.status).toBe(403);
    });
  });

  describe('Hobby Records, Custom Tags, Media & Parent-Space Privacy Isolation', () => {
    it('creates a standalone record without a project, with custom tags and media metadata', async () => {
      const res = await request(app)
        .post('/api/v1/records')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: 1,
          title: 'Wet-on-wet sky wash',
          notes: 'Tested ultramarine and burnt sienna mixing.',
          record_type: 'practice',
          visibility: 'public',
          tags: ['Watercolour', 'WetOnWet', 'Watercolour'],
          media: [
            {
              url: 'https://example.com/sky.jpg',
              media_type: 'image',
              caption: 'First wash',
              provider: 'external',
            },
          ],
        });

      expect(res.status).toBe(201);
      const record = res.body.data;
      expect(record.project_id).toBeNull();
      expect(record.tags.length).toBe(2); // deduplicated
      expect(record.media.length).toBe(1);
      expect(record.media[0].url).toBe('https://example.com/sky.jpg');
      createdRecordIds.push(record.id);
    });

    it('creates a record associated with a project and clears project_id when project is deleted', async () => {
      const projectRes = await request(app)
        .post('/api/v1/projects')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: 1,
          title: 'Temporary Project',
          visibility: 'public',
        });
      expect(projectRes.status).toBe(201);
      const tempProjectId = projectRes.body.data.id as number;

      const recRes = await request(app)
        .post('/api/v1/records')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: 1,
          project_id: tempProjectId,
          title: 'Project Linked Study',
          notes: 'Part of temp project.',
          visibility: 'public',
        });
      expect(recRes.status).toBe(201);
      expect(recRes.body.data.project_id).toBe(tempProjectId);
      const recId = recRes.body.data.id as number;
      createdRecordIds.push(recId);

      // Delete the project
      const delProj = await request(app)
        .delete(`/api/v1/projects/${tempProjectId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delProj.status).toBe(200);

      // Record still exists, with project_id === null
      const getRec = await request(app)
        .get(`/api/v1/records/${recId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(getRec.status).toBe(200);
      expect(getRec.body.data.project_id).toBeNull();
    });

    it('enforces strict privacy: private record cannot be fetched by ID, and public record in private space is hidden from non-owners', async () => {
      const privateSpaceId = createdSpaceIds[0];

      // Public record inside a PRIVATE Hobby Space
      const pubInPrivRes = await request(app)
        .post('/api/v1/records')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: privateSpaceId,
          title: 'Public Note in Private Space',
          notes: 'Should not leak to non-owners.',
          visibility: 'public',
          tags: ['SecretSpaceTag'],
        });
      expect(pubInPrivRes.status).toBe(201);
      const pubInPrivId = pubInPrivRes.body.data.id as number;
      createdRecordIds.push(pubInPrivId);

      // Private record inside a PUBLIC Hobby Space
      const privInPubRes = await request(app)
        .post('/api/v1/records')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({
          hobby_space_id: 1,
          title: 'Private Note in Public Space',
          notes: 'Personal reflection.',
          visibility: 'private',
        });
      expect(privInPubRes.status).toBe(201);
      const privInPubId = privInPubRes.body.data.id as number;
      createdRecordIds.push(privInPubId);

      // Non-owner cannot fetch either by direct ID
      const julianGet1 = await request(app)
        .get(`/api/v1/records/${pubInPrivId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianGet1.status).toBe(403);

      const julianGet2 = await request(app)
        .get(`/api/v1/records/${privInPubId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianGet2.status).toBe(403);

      // Anonymous public feed must exclude both
      const pubFeed = await request(app).get('/api/v1/records?scope=public&per_page=50');
      expect(pubFeed.status).toBe(200);
      const feedIds = pubFeed.body.data.map((r: { id: number }) => r.id);
      expect(feedIds).not.toContain(pubInPrivId);
      expect(feedIds).not.toContain(privInPubId);
    });

    it('supports pagination, tag filtering, and custom tags listing', async () => {
      const tagFiltered = await request(app).get('/api/v1/records?scope=public&tag=wetonwet&page=1&per_page=5');
      expect(tagFiltered.status).toBe(200);
      expect(tagFiltered.body.meta).toBeDefined();
      expect(tagFiltered.body.meta.per_page).toBe(5);
      expect(tagFiltered.body.data.length).toBeGreaterThanOrEqual(1);

      const tagsRes = await request(app)
        .get('/api/v1/tags')
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(tagsRes.status).toBe(200);
      expect(Array.isArray(tagsRes.body.data)).toBe(true);
      const tagSlugs = tagsRes.body.data.map((t: { slug: string }) => t.slug);
      expect(tagSlugs).toContain('wetonwet');
    });

    it('prevents non-owners from editing or deleting records and soft-deletes on owner DELETE', async () => {
      const recId = createdRecordIds[0];

      const julianEdit = await request(app)
        .put(`/api/v1/records/${recId}`)
        .set('Authorization', `Bearer ${julianToken}`)
        .send({ title: 'Tampered' });
      expect(julianEdit.status).toBe(403);

      const julianDel = await request(app)
        .delete(`/api/v1/records/${recId}`)
        .set('Authorization', `Bearer ${julianToken}`);
      expect(julianDel.status).toBe(403);

      const mayaDel = await request(app)
        .delete(`/api/v1/records/${recId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(mayaDel.status).toBe(200);

      const afterDel = await request(app)
        .get(`/api/v1/records/${recId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(afterDel.status).toBe(404);
    });
  });

  describe('Hobby Space Cascade Deletion', () => {
    it('deletes a Hobby Space and cascades cleanly to its projects and records', async () => {
      const spaceRes = await request(app)
        .post('/api/v1/spaces')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ name: 'Disposable Space', visibility: 'private' });
      expect(spaceRes.status).toBe(201);
      const spaceId = spaceRes.body.data.id as number;

      const projRes = await request(app)
        .post('/api/v1/projects')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ hobby_space_id: spaceId, title: 'Disposable Project', visibility: 'private' });
      expect(projRes.status).toBe(201);
      const projId = projRes.body.data.id as number;

      const recRes = await request(app)
        .post('/api/v1/records')
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ hobby_space_id: spaceId, project_id: projId, title: 'Disposable Record', visibility: 'private' });
      expect(recRes.status).toBe(201);
      const recId = recRes.body.data.id as number;

      const delSpace = await request(app)
        .delete(`/api/v1/spaces/${spaceId}`)
        .set('Authorization', `Bearer ${mayaToken}`);
      expect(delSpace.status).toBe(200);

      const checkProj = await prisma.project.findUnique({ where: { id: projId } });
      const checkRec = await prisma.hobbyRecord.findUnique({ where: { id: recId } });
      expect(checkProj).toBeNull();
      expect(checkRec).toBeNull();
    });
  });
});
