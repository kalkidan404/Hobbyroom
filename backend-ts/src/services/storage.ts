import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import sharp from 'sharp';
import { loadConfig } from '../config/env.js';
import { logger } from '../lib/logger.js';

export const ALLOWED_FOLDERS = new Set([
  'profiles',
  'hobby-spaces',
  'records',
  'projects',
  'communities',
]);

export const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
export const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov']);

export const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
export const VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaValidationError';
  }
}

export class MediaStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaStorageError';
  }
}

export interface UploadedMediaMetadata {
  provider: 'cloudinary' | 'local';
  public_id: string;
  url: string;
  media_type: 'image' | 'video';
  mime_type: string;
  format: string;
  file_size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
}

function configureCloudinary() {
  const cfg = loadConfig();
  if (!cfg.cloudinaryCloudName || !cfg.cloudinaryApiKey || !cfg.cloudinaryApiSecret) {
    throw new MediaStorageError(
      'Cloudinary storage is enabled but credentials are not configured.',
    );
  }
  cloudinary.config({
    cloud_name: cfg.cloudinaryCloudName,
    api_key: cfg.cloudinaryApiKey,
    api_secret: cfg.cloudinaryApiSecret,
    secure: true,
  });
  return cfg;
}

function hasValidVideoMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length < 12) return false;
  if (ext === 'webm') {
    // EBML header: 1A 45 DF A3
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  // mp4 / mov: ISO Base Media File Format 'ftyp' box at offset 4
  return buf.subarray(4, 8).toString('ascii') === 'ftyp';
}

export async function saveUploadedFile(input: {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  folder?: string;
}): Promise<UploadedMediaMetadata> {
  const { buffer, originalname, mimetype } = input;
  const folder = (input.folder || 'records').trim().toLowerCase();

  if (!ALLOWED_FOLDERS.has(folder) || folder.includes('..') || folder.includes('/')) {
    throw new MediaValidationError('Invalid upload folder.');
  }
  if (!originalname || !originalname.includes('.')) {
    throw new MediaValidationError('File must have a valid extension.');
  }

  const safeBase = path.basename(originalname);
  const ext = safeBase.split('.').pop()?.toLowerCase() ?? '';
  const mime = (mimetype || '').toLowerCase().split(';')[0].trim();

  let mediaType: 'image' | 'video';
  let maxBytes: number;

  if (IMAGE_EXTENSIONS.has(ext) && IMAGE_MIMES.has(mime)) {
    mediaType = 'image';
    maxBytes = MAX_IMAGE_BYTES;
  } else if (VIDEO_EXTENSIONS.has(ext) && VIDEO_MIMES.has(mime)) {
    mediaType = 'video';
    maxBytes = MAX_VIDEO_BYTES;
  } else {
    throw new MediaValidationError(
      'Unsupported file type. Allowed images: png, jpg, jpeg, webp, gif; videos: mp4, webm, mov.',
    );
  }

  const size = buffer.length;
  if (size === 0) {
    throw new MediaValidationError('Uploaded file is empty.');
  }
  if (size > maxBytes) {
    throw new MediaValidationError(
      `File exceeds maximum allowed size (${Math.floor(maxBytes / (1024 * 1024))} MB).`,
    );
  }

  let width: number | null = null;
  let height: number | null = null;

  if (mediaType === 'image') {
    try {
      const meta = await sharp(buffer).metadata();
      if (!meta.width || !meta.height || !meta.format) {
        throw new MediaValidationError('Invalid or corrupted image file.');
      }
      width = meta.width;
      height = meta.height;
    } catch (err) {
      if (err instanceof MediaValidationError) throw err;
      throw new MediaValidationError('Invalid or corrupted image file.');
    }
  } else if (!hasValidVideoMagicBytes(buffer, ext)) {
    throw new MediaValidationError('Invalid or corrupted video file.');
  }

  const cfg = loadConfig();
  const randomId = crypto.randomUUID().replace(/-/g, '');

  if (cfg.storageProvider === 'cloudinary') {
    configureCloudinary();
    const baseFolder = cfg.cloudinaryBaseFolder.replace(/^\/+|\/+$/g, '');
    const cloudFolder = `${baseFolder}/${folder}`;
    const deliveryType = folder === 'communities' ? 'upload' : 'authenticated';

    const result = await new Promise<{
      public_id?: string;
      secure_url?: string;
      format?: string;
      bytes?: number;
      width?: number;
      height?: number;
      duration?: number;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: cloudFolder,
          public_id: randomId,
          resource_type: mediaType,
          type: deliveryType,
          use_filename: false,
          unique_filename: false,
        },
        (error, res) => {
          if (error || !res) {
            reject(new MediaStorageError('Cloud media upload failed.'));
          } else {
            resolve(res);
          }
        },
      );
      stream.end(buffer);
    });

    if (!result.public_id || !result.secure_url) {
      throw new MediaStorageError('Cloud media upload returned incomplete metadata.');
    }

    return {
      provider: 'cloudinary',
      public_id: result.public_id,
      url: result.secure_url,
      media_type: mediaType,
      mime_type: mime,
      format: result.format || ext,
      file_size: Number(result.bytes || size),
      width: result.width ?? width,
      height: result.height ?? height,
      duration: result.duration ?? null,
    };
  }

  // Local fallback for development when STORAGE_PROVIDER != cloudinary
  const uploadDir = path.resolve(process.cwd(), 'uploads', folder);
  await fs.mkdir(uploadDir, { recursive: true });
  const storedName = `${randomId}.${ext}`;
  await fs.writeFile(path.join(uploadDir, storedName), buffer);

  return {
    provider: 'local',
    public_id: `${folder}/${storedName}`,
    url: `/uploads/${folder}/${storedName}`,
    media_type: mediaType,
    mime_type: mime,
    format: ext,
    file_size: size,
    width,
    height,
    duration: null,
  };
}

export const DEFAULT_SIGNED_URL_TTL_SECONDS = 900; // 15 minutes

export interface ParsedCloudinaryUrl {
  cloudName: string;
  resourceType: 'image' | 'video';
  deliveryType: 'upload' | 'authenticated';
  publicId: string;
  format: string;
}

export function parseCloudinaryUrl(rawUrl: string): ParsedCloudinaryUrl | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    if (u.hostname === 'res.cloudinary.com') {
      const m = /^\/([^/]+)\/(image|video)\/(upload|authenticated)\/(.+)$/.exec(u.pathname);
      if (!m) return null;
      const [, cloudName, resourceType, deliveryType, rest] = m;
      const parts = rest.split('/').filter(Boolean);
      while (parts.length > 0 && (/^s--[^/]+--$/.test(parts[0]) || /^v\d+$/.test(parts[0]))) {
        parts.shift();
      }
      if (parts.length === 0) return null;
      const joined = parts.join('/');
      const dotIdx = joined.lastIndexOf('.');
      const publicId = dotIdx > 0 ? joined.slice(0, dotIdx) : joined;
      const format = dotIdx > 0 ? joined.slice(dotIdx + 1).toLowerCase() : '';
      return {
        cloudName,
        resourceType: resourceType as 'image' | 'video',
        deliveryType: deliveryType as 'upload' | 'authenticated',
        publicId,
        format,
      };
    }
    if (u.hostname === 'api.cloudinary.com') {
      const m = /^\/v1_1\/([^/]+)\/(image|video)\/download$/.exec(u.pathname);
      if (!m) return null;
      const [, cloudName, resourceType] = m;
      const publicId = u.searchParams.get('public_id') || '';
      const format = (u.searchParams.get('format') || '').toLowerCase();
      const type = u.searchParams.get('type') === 'upload' ? 'upload' : 'authenticated';
      if (!publicId) return null;
      return {
        cloudName,
        resourceType: resourceType as 'image' | 'video',
        deliveryType: type,
        publicId,
        format,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeStoredCloudinaryUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const parsed = parseCloudinaryUrl(rawUrl);
  if (!parsed || parsed.deliveryType !== 'authenticated') {
    return rawUrl;
  }
  const suffix = parsed.format ? `.${parsed.format}` : '';
  return `https://res.cloudinary.com/${parsed.cloudName}/${parsed.resourceType}/authenticated/${parsed.publicId}${suffix}`;
}

export function signMediaUrlIfNeeded(
  provider: string | null | undefined,
  publicId: string | null | undefined,
  url: string,
  mediaType: 'image' | 'video' | string = 'image',
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
): string {
  const parsed = parseCloudinaryUrl(url);
  const isAuth = url.includes('/authenticated/') || parsed?.deliveryType === 'authenticated';
  const resolvedPublicId = publicId || parsed?.publicId;
  if (provider !== 'cloudinary' || !resolvedPublicId || !isAuth) {
    return url;
  }

  const rType = mediaType === 'video' ? 'video' : 'image';
  const format = parsed?.format || (rType === 'video' ? 'mp4' : 'png');
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;

  try {
    configureCloudinary();
    if (typeof cloudinary.utils?.private_download_url === 'function') {
      return cloudinary.utils.private_download_url(resolvedPublicId, format, {
        resource_type: rType,
        type: 'authenticated',
        expires_at: expiresAt,
        attachment: false,
      });
    }
    if (typeof cloudinary.url === 'function') {
      return cloudinary.url(resolvedPublicId, {
        resource_type: rType,
        type: 'authenticated',
        sign_url: true,
        secure: true,
      });
    }
    return url;
  } catch {
    return url;
  }
}

export function signCoverUrlIfNeeded(
  coverUrl: string | null | undefined,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
): string | null {
  if (!coverUrl) return null;
  const parsed = parseCloudinaryUrl(coverUrl);
  if (!parsed || parsed.deliveryType !== 'authenticated') {
    return coverUrl;
  }
  return signMediaUrlIfNeeded(
    'cloudinary',
    parsed.publicId,
    coverUrl,
    parsed.resourceType,
    ttlSeconds,
  );
}

export async function deleteMediaAsset(
  provider: string | null | undefined,
  publicId: string | null | undefined,
  resourceType: 'image' | 'video' | string = 'image',
  deliveryTypeOrUrl: 'upload' | 'authenticated' | string = 'upload',
): Promise<void> {
  if (!publicId || publicId.includes('..')) {
    return;
  }

  const deliveryType =
    deliveryTypeOrUrl === 'authenticated' ||
    (typeof deliveryTypeOrUrl === 'string' && deliveryTypeOrUrl.includes('/authenticated/'))
      ? 'authenticated'
      : 'upload';

  if (provider === 'cloudinary') {
    try {
      configureCloudinary();
      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType === 'video' ? 'video' : 'image',
        type: deliveryType,
      });
    } catch (err) {
      logger.warn({ err, publicId }, 'Failed to delete Cloudinary asset');
    }
    return;
  }

  if (provider === 'local') {
    try {
      const uploadRoot = path.resolve(process.cwd(), 'uploads');
      const candidate = path.resolve(uploadRoot, publicId);
      if (candidate.startsWith(uploadRoot + path.sep)) {
        await fs.unlink(candidate).catch(() => undefined);
      }
    } catch (err) {
      logger.warn({ err, publicId }, 'Failed to delete local media asset');
    }
  }
}
