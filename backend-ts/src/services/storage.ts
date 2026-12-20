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

export async function deleteMediaAsset(
  provider: string | null | undefined,
  publicId: string | null | undefined,
  resourceType: 'image' | 'video' | string = 'image',
): Promise<void> {
  if (!publicId || publicId.includes('..')) {
    return;
  }

  if (provider === 'cloudinary') {
    try {
      configureCloudinary();
      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType === 'video' ? 'video' : 'image',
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
