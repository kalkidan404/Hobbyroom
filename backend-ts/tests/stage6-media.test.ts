import { PassThrough } from 'node:stream';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUploadStream = vi.fn();
const mockDestroy = vi.fn();

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload_stream: (...args: unknown[]) => mockUploadStream(...args),
      destroy: (...args: unknown[]) => mockDestroy(...args),
    },
  },
}));

import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const app = createApp();

async function login(email: string, password = 'Hobbyroom123!'): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.access_token as string;
}

describe('Stage 6: Cloudinary Media Uploads & Management', () => {
  let mayaToken = '';
  let julianToken = '';
  let regularToken = '';
  let regularId = 0;

  let spaceId = 0;
  let recordId = 0;
  let validPngBuffer: Buffer;
  let validMp4Buffer: Buffer;

  const prevEnv = {
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    CLOUDINARY_BASE_FOLDER: process.env.CLOUDINARY_BASE_FOLDER,
  };

  beforeAll(async () => {
    process.env.STORAGE_PROVIDER = 'cloudinary';
    process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
    process.env.CLOUDINARY_API_KEY = 'test-api-key';
    process.env.CLOUDINARY_API_SECRET = 'test-api-secret';
    process.env.CLOUDINARY_BASE_FOLDER = 'hobbyroom/test';

    validPngBuffer = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 120, g: 160, b: 90 } },
    })
      .png()
      .toBuffer();

    // Minimal ISO BMFF header with 'ftypisom' at offset 4
    validMp4Buffer = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02,
      0x00,
    ]);

    mayaToken = await login('maya@hobbyroom.app');
    julianToken = await login('julian@hobbyroom.app');

    const reg = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Regular Media User',
      username: 'regular_media_s6',
      email: 'regular_s6@hobbyroom.app',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    regularToken = reg.body.data.access_token;
    regularId = reg.body.data.user.id;

    const spaceRes = await request(app)
      .post('/api/v1/spaces')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ name: 'Stage 6 Media Space', visibility: 'public' });
    expect(spaceRes.status).toBe(201);
    spaceId = spaceRes.body.data.id;

    const recRes = await request(app)
      .post('/api/v1/records')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ hobby_space_id: spaceId, title: 'Media Record', visibility: 'public' });
    expect(recRes.status).toBe(201);
    recordId = recRes.body.data.id;
  });

  beforeEach(() => {
    mockUploadStream.mockReset();
    mockDestroy.mockReset();

    mockUploadStream.mockImplementation(
      (
        opts: { folder?: string; public_id?: string; resource_type?: string },
        cb: (err: unknown, res?: unknown) => void,
      ) => {
        const pt = new PassThrough();
        pt.on('finish', () => {
          const pid = `${opts.folder ?? 'hobbyroom/test/records'}/${opts.public_id ?? 'abc'}`;
          cb(null, {
            public_id: pid,
            secure_url: `https://res.cloudinary.com/test-cloud/${opts.resource_type ?? 'image'}/upload/${pid}`,
            format: opts.resource_type === 'video' ? 'mp4' : 'png',
            bytes: opts.resource_type === 'video' ? validMp4Buffer.length : validPngBuffer.length,
            width: opts.resource_type === 'video' ? null : 4,
            height: opts.resource_type === 'video' ? null : 4,
            duration: opts.resource_type === 'video' ? 1.5 : null,
          });
        });
        return pt;
      },
    );
    mockDestroy.mockResolvedValue({ result: 'ok' });
  });

  afterAll(async () => {
    process.env.STORAGE_PROVIDER = prevEnv.STORAGE_PROVIDER;
    process.env.CLOUDINARY_CLOUD_NAME = prevEnv.CLOUDINARY_CLOUD_NAME;
    process.env.CLOUDINARY_API_KEY = prevEnv.CLOUDINARY_API_KEY;
    process.env.CLOUDINARY_API_SECRET = prevEnv.CLOUDINARY_API_SECRET;
    process.env.CLOUDINARY_BASE_FOLDER = prevEnv.CLOUDINARY_BASE_FOLDER;

    if (recordId) {
      await prisma.hobbyRecord.deleteMany({ where: { id: recordId } });
    }
    if (spaceId) {
      await prisma.hobbySpace.deleteMany({ where: { id: spaceId } });
    }
    if (regularId) {
      await prisma.user.deleteMany({ where: { id: regularId } });
    }
    await prisma.$disconnect();
  });

  it('requires authentication and uploads valid image & video to mocked Cloudinary', async () => {
    const unauth = await request(app)
      .post('/api/v1/media/upload')
      .attach('file', validPngBuffer, { filename: 'test.png', contentType: 'image/png' });
    expect(unauth.status).toBe(401);

    const imgRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${mayaToken}`)
      .field('folder', 'records')
      .attach('file', validPngBuffer, { filename: 'sketch.png', contentType: 'image/png' });

    expect(imgRes.status).toBe(201);
    expect(imgRes.body.data.provider).toBe('cloudinary');
    expect(imgRes.body.data.media_type).toBe('image');
    expect(imgRes.body.data.width).toBe(4);
    expect(imgRes.body.data.height).toBe(4);
    expect(imgRes.body.data.url).toContain('https://res.cloudinary.com/test-cloud/');
    expect(mockUploadStream).toHaveBeenCalledTimes(1);

    const vidRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${mayaToken}`)
      .field('folder', 'records')
      .attach('file', validMp4Buffer, { filename: 'clip.mp4', contentType: 'video/mp4' });

    expect(vidRes.status).toBe(201);
    expect(vidRes.body.data.media_type).toBe('video');
    expect(vidRes.body.data.duration).toBe(1.5);
  });

  it('rejects unsupported file types, corrupted image content, oversized images, and invalid folders', async () => {
    const badType = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.from('hello world'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(badType.status).toBe(400);

    // Fake PNG with invalid bytes (fails sharp metadata verification)
    const fakePng = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.from('not-actually-a-png'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(fakePng.status).toBe(400);

    // Oversized image (> 10 MB)
    const oversized = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 100), {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(oversized.status).toBe(400);

    // Path traversal / invalid folder
    const badFolder = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${mayaToken}`)
      .field('folder', '../secrets')
      .attach('file', validPngBuffer, { filename: 'ok.png', contentType: 'image/png' });
    expect(badFolder.status).toBe(400);

    // Regular user cannot upload to communities folder
    const commForbidden = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${regularToken}`)
      .field('folder', 'communities')
      .attach('file', validPngBuffer, { filename: 'comm.png', contentType: 'image/png' });
    expect(commForbidden.status).toBe(403);

    // Moderator Julian can upload to communities folder
    const commAllowed = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${julianToken}`)
      .field('folder', 'communities')
      .attach('file', validPngBuffer, { filename: 'comm.png', contentType: 'image/png' });
    expect(commAllowed.status).toBe(201);
  });

  it('attaches media to owned record, enforces ownership, and deletes safely with Cloudinary failure tolerance', async () => {
    // Non-owner cannot attach media to Maya's record
    const nonOwnerAttach = await request(app)
      .post(`/api/v1/records/${recordId}/media`)
      .set('Authorization', `Bearer ${regularToken}`)
      .attach('file', validPngBuffer, { filename: 'intrude.png', contentType: 'image/png' });
    expect(nonOwnerAttach.status).toBe(403);
    expect(mockUploadStream).not.toHaveBeenCalled();

    // Owner attaches media
    const attachRes = await request(app)
      .post(`/api/v1/records/${recordId}/media`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .field('caption', 'Attached PNG')
      .attach('file', validPngBuffer, { filename: 'attached.png', contentType: 'image/png' });
    expect(attachRes.status).toBe(201);
    const mediaId = attachRes.body.data.id as number;
    const publicId = attachRes.body.data.public_id as string;

    // Non-owner cannot delete Maya's media
    const nonOwnerDel = await request(app)
      .delete(`/api/v1/records/${recordId}/media/${mediaId}`)
      .set('Authorization', `Bearer ${regularToken}`);
    expect(nonOwnerDel.status).toBe(403);
    expect(mockDestroy).not.toHaveBeenCalled();

    // Simulate Cloudinary destroy failure — DB delete still succeeds cleanly
    mockDestroy.mockRejectedValueOnce(new Error('Cloudinary timeout'));
    const delRes = await request(app)
      .delete(`/api/v1/records/${recordId}/media/${mediaId}`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(delRes.status).toBe(200);
    expect(mockDestroy).toHaveBeenCalledWith(publicId, { resource_type: 'image' });

    const checkRow = await prisma.recordMedia.findUnique({ where: { id: mediaId } });
    expect(checkRow).toBeNull();
  });

  it('cleans up newly uploaded Cloudinary asset if DB persistence fails', async () => {
    const createSpy = vi
      .spyOn(prisma.recordMedia, 'create')
      .mockRejectedValueOnce(new Error('Simulated DB failure'));

    const res = await request(app)
      .post(`/api/v1/records/${recordId}/media`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', validPngBuffer, { filename: 'rollback.png', contentType: 'image/png' });

    expect(res.status).toBe(500);
    expect(mockUploadStream).toHaveBeenCalledTimes(1);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    createSpy.mockRestore();
  });
});
