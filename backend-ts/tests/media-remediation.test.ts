import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  normalizeStoredCloudinaryUrl,
  parseCloudinaryUrl,
  signCoverUrlIfNeeded,
  signMediaUrlIfNeeded,
} from '../src/services/storage.js';
import {
  auditLegacyCloudinaryAssets,
  classifyAsset,
  runRemediation,
} from '../src/scripts/remediate-cloudinary-media.js';

const mockRename = vi.fn();
const mockResource = vi.fn();

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      rename: (...args: unknown[]) => mockRename(...args),
    },
    api: {
      resource: (...args: unknown[]) => mockResource(...args),
    },
    utils: {
      private_download_url: (
        publicId: string,
        format: string,
        opts: { resource_type: string; type: string; expires_at: number },
      ) =>
        `https://api.cloudinary.com/v1_1/demo/${opts.resource_type}/download?public_id=${encodeURIComponent(publicId)}&format=${format}&type=${opts.type}&expires_at=${opts.expires_at}&signature=sig123`,
    },
  },
}));

describe('Cloudinary Media Remediation & Expiring Signed URLs', () => {
  beforeEach(() => {
    process.env.CLOUDINARY_CLOUD_NAME = 'demo';
    process.env.CLOUDINARY_API_KEY = 'key';
    process.env.CLOUDINARY_API_SECRET = 'secret';
    mockRename.mockReset();
    mockRename.mockResolvedValue({ public_id: 'ok' });
    mockResource.mockReset();
  });

  it('1 & 2. Classifies legacy public vs private media and remediates only non-public assets in-place', async () => {
    expect(
      classifyAsset({ spaceVisibility: 'public', recordVisibility: 'public' }),
    ).toBe('public');
    expect(
      classifyAsset({ spaceVisibility: 'public', recordVisibility: 'private' }),
    ).toBe('private_record');
    expect(
      classifyAsset({ spaceVisibility: 'private', recordVisibility: 'public' }),
    ).toBe('private_space');
    expect(
      classifyAsset({ spaceVisibility: 'public', projectVisibility: 'private', recordVisibility: 'public' }),
    ).toBe('private_project');
    expect(
      classifyAsset({ spaceVisibility: 'public', recordVisibility: 'followers' }),
    ).toBe('followers_only');

    const updatedMedia: unknown[] = [];
    const updatedSpaces: unknown[] = [];
    const updatedProjects: unknown[] = [];

    const mockPrisma = {
      recordMedia: {
        findMany: vi.fn(async () => [
          {
            id: 1,
            provider: 'cloudinary',
            publicId: 'hobbyroom/prod/records/pub1',
            url: 'https://res.cloudinary.com/demo/image/upload/v1/hobbyroom/prod/records/pub1.jpg',
            record: {
              visibility: 'public',
              hobbySpace: { visibility: 'public' },
              project: null,
              owner: { profile: { profileVisibility: 'public' } },
            },
          },
          {
            id: 2,
            provider: 'cloudinary',
            publicId: 'hobbyroom/prod/records/priv1',
            url: 'https://res.cloudinary.com/demo/image/upload/v1/hobbyroom/prod/records/priv1.png',
            record: {
              visibility: 'private',
              hobbySpace: { visibility: 'public' },
              project: null,
              owner: { profile: { profileVisibility: 'public' } },
            },
          },
        ]),
        update: vi.fn(async (arg: unknown) => updatedMedia.push(arg)),
      },
      hobbySpace: {
        findMany: vi.fn(async () => [
          {
            id: 10,
            visibility: 'private',
            coverUrl: 'https://res.cloudinary.com/demo/image/upload/hobbyroom/prod/hobby-spaces/cov1.jpg',
            owner: { profile: { profileVisibility: 'public' } },
          },
        ]),
        update: vi.fn(async (arg: unknown) => updatedSpaces.push(arg)),
      },
      project: {
        findMany: vi.fn(async () => [
          {
            id: 20,
            visibility: 'followers',
            coverUrl: 'https://res.cloudinary.com/demo/image/upload/hobbyroom/prod/projects/proj1.webp',
            hobbySpace: { visibility: 'public' },
            owner: { profile: { profileVisibility: 'public' } },
          },
        ]),
        update: vi.fn(async (arg: unknown) => updatedProjects.push(arg)),
      },
    } as unknown as Parameters<typeof auditLegacyCloudinaryAssets>[0];

    // Dry-run: audits without mutating
    const dry = await runRemediation(mockPrisma, false);
    expect(dry.totalLegacy).toBe(4);
    expect(dry.byClassification.public).toBe(1);
    expect(dry.toRemediate).toHaveLength(3);
    expect(mockRename).not.toHaveBeenCalled();
    expect(updatedMedia).toHaveLength(0);

    // Apply: converts only the 3 non-public assets in-place; leaves public asset untouched
    const applied = await runRemediation(mockPrisma, true);
    expect(applied.converted).toBe(3);
    expect(applied.failed).toBe(0);
    expect(mockRename).toHaveBeenCalledTimes(3);
    expect(updatedMedia).toHaveLength(1);
    expect(updatedSpaces).toHaveLength(1);
    expect(updatedProjects).toHaveLength(1);
  });

  it('3, 4, 5, 6. Signs authenticated media & cover URLs with expires_at, normalizes canonical URLs, and leaves legacy public URLs intact', () => {
    // Legacy public upload URL is returned untouched
    const legacyPub = 'https://res.cloudinary.com/demo/image/upload/v1/hobbyroom/pub.jpg';
    expect(signCoverUrlIfNeeded(legacyPub)).toBe(legacyPub);
    expect(signMediaUrlIfNeeded('cloudinary', 'hobbyroom/pub', legacyPub, 'image')).toBe(legacyPub);

    // Authenticated cover URL gets a short-lived expiring signed URL
    const authCover = 'https://res.cloudinary.com/demo/image/authenticated/hobbyroom/prod/hobby-spaces/cov1.jpg';
    const nowSec = Math.floor(Date.now() / 1000);
    const signedCover = signCoverUrlIfNeeded(authCover, 300);
    expect(signedCover).toContain('https://api.cloudinary.com/v1_1/demo/image/download');
    expect(signedCover).toContain('type=authenticated');
    const urlObj = new URL(signedCover!);
    const expiresAt = Number(urlObj.searchParams.get('expires_at'));
    expect(expiresAt).toBeGreaterThanOrEqual(nowSec + 295);
    expect(expiresAt).toBeLessThanOrEqual(nowSec + 310);

    // Normalizing the expiring download URL strips signature/expires_at back to canonical /authenticated/ URL
    const normalized = normalizeStoredCloudinaryUrl(signedCover);
    expect(normalized).toBe(authCover);
    expect(parseCloudinaryUrl(signedCover!)?.deliveryType).toBe('authenticated');
  });

  it('recovers safely when Cloudinary asset was already converted in an interrupted run', async () => {
    mockRename.mockRejectedValueOnce(Object.assign(new Error('Not found'), { http_code: 404 }));
    mockResource.mockResolvedValueOnce({ public_id: 'hobbyroom/prod/records/priv1', type: 'authenticated' });

    const updates: unknown[] = [];
    const mockPrisma = {
      recordMedia: {
        findMany: vi.fn(async () => [
          {
            id: 2,
            provider: 'cloudinary',
            publicId: 'hobbyroom/prod/records/priv1',
            url: 'https://res.cloudinary.com/demo/image/upload/hobbyroom/prod/records/priv1.png',
            record: {
              visibility: 'private',
              hobbySpace: { visibility: 'public' },
              project: null,
              owner: { profile: { profileVisibility: 'public' } },
            },
          },
        ]),
        update: vi.fn(async (arg: unknown) => updates.push(arg)),
      },
      hobbySpace: { findMany: vi.fn(async () => []), update: vi.fn() },
      project: { findMany: vi.fn(async () => []), update: vi.fn() },
    } as unknown as Parameters<typeof auditLegacyCloudinaryAssets>[0];

    const res = await runRemediation(mockPrisma, true);
    expect(res.converted).toBe(1);
    expect(res.failed).toBe(0);
    expect(mockResource).toHaveBeenCalledWith('hobbyroom/prod/records/priv1', {
      resource_type: 'image',
      type: 'authenticated',
    });
    expect(updates).toHaveLength(1);
  });
});
