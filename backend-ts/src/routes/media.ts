import fs from 'node:fs/promises';
import os from 'node:os';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { prisma } from '../lib/prisma.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import {
  ALLOWED_FOLDERS,
  deleteMediaAsset,
  MAX_VIDEO_BYTES,
  MediaStorageError,
  MediaValidationError,
  saveUploadedFile,
  signMediaUrlIfNeeded,
} from '../services/storage.js';
import { created, errorResponse, ok } from '../utils/responses.js';

export const mediaRouter = Router();

const upload = multer({
  dest: os.tmpdir(),
  limits: {
    fileSize: MAX_VIDEO_BYTES,
    files: 1,
  },
});

const uploadRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many upload requests. Please try again shortly.',
    },
  },
});

mediaRouter.post(
  '/media/upload',
  requireAuth,
  uploadRateLimiter,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return errorResponse(res, 'VALIDATION_ERROR', 'File exceeds maximum allowed size.', 400);
        }
        return errorResponse(res, 'VALIDATION_ERROR', err.message, 400);
      }
      if (err) {
        return next(err);
      }
      return next();
    });
  },
  async (req: AuthenticatedRequest, res, next) => {
    const tempPath = req.file?.path;
    try {
      if (!req.file) {
        return errorResponse(res, 'VALIDATION_ERROR', 'No file field found in request.');
      }

      const folder = String(req.body?.folder || req.query.folder || 'records')
        .trim()
        .toLowerCase();

      if (!ALLOWED_FOLDERS.has(folder)) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Invalid upload folder.');
      }
      if (folder === 'communities' && !['admin', 'moderator'].includes(req.user!.role)) {
        return errorResponse(
          res,
          'FORBIDDEN',
          'Only moderators or admins can upload community assets.',
          403,
        );
      }

      const buffer = await fs.readFile(req.file.path);
      const meta = await saveUploadedFile({
        buffer,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        folder,
      });

      return created(res, {
        ...meta,
        url: signMediaUrlIfNeeded(meta.provider, meta.public_id, meta.url, meta.media_type),
      });
    } catch (err) {
      if (err instanceof MediaValidationError) {
        return errorResponse(res, 'VALIDATION_ERROR', err.message, 400);
      }
      if (err instanceof MediaStorageError) {
        return errorResponse(res, 'STORAGE_ERROR', err.message, 502);
      }
      return next(err);
    } finally {
      if (tempPath) {
        await fs.unlink(tempPath).catch(() => undefined);
      }
    }
  },
);

mediaRouter.post(
  '/records/:recordId/media',
  requireAuth,
  uploadRateLimiter,
  upload.single('file'),
  async (req: AuthenticatedRequest, res, next) => {
    const tempPath = req.file?.path;
    let uploadedPublicId: string | null = null;
    let uploadedProvider: 'cloudinary' | 'local' | null = null;
    let uploadedType: 'image' | 'video' = 'image';

    try {
      const recordId = Number(req.params.recordId);
      const record = Number.isInteger(recordId)
        ? await prisma.hobbyRecord.findUnique({ where: { id: recordId } })
        : null;

      if (!record || record.isRemoved) {
        return errorResponse(res, 'NOT_FOUND', 'Record not found.', 404);
      }
      if (record.userId !== req.user!.id) {
        return errorResponse(res, 'FORBIDDEN', 'You cannot upload media to this record.', 403);
      }
      if (!req.file) {
        return errorResponse(res, 'VALIDATION_ERROR', 'No file field found in request.');
      }

      const buffer = await fs.readFile(req.file.path);
      const meta = await saveUploadedFile({
        buffer,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        folder: 'records',
      });
      uploadedPublicId = meta.public_id;
      uploadedProvider = meta.provider;
      uploadedType = meta.media_type;

      const mediaRow = await prisma.recordMedia.create({
        data: {
          recordId: record.id,
          provider: meta.provider,
          publicId: meta.public_id,
          mediaType: meta.media_type,
          url: meta.url,
          mimeType: meta.mime_type,
          format: meta.format,
          fileSize: meta.file_size,
          width: meta.width,
          height: meta.height,
          duration: meta.duration,
          sortOrder: Number(req.body?.sort_order || 0),
        },
      });

      return created(res, {
        id: mediaRow.id,
        record_id: mediaRow.recordId,
        provider: mediaRow.provider,
        public_id: mediaRow.publicId,
        media_type: mediaRow.mediaType,
        url: mediaRow.url,
        mime_type: mediaRow.mimeType,
        format: mediaRow.format,
        file_size: mediaRow.fileSize,
        width: mediaRow.width,
        height: mediaRow.height,
        duration: mediaRow.duration,
        sort_order: mediaRow.sortOrder,
      });
    } catch (err) {
      if (uploadedPublicId && uploadedProvider) {
        await deleteMediaAsset(uploadedProvider, uploadedPublicId, uploadedType);
      }
      if (err instanceof MediaValidationError) {
        return errorResponse(res, 'VALIDATION_ERROR', err.message, 400);
      }
      if (err instanceof MediaStorageError) {
        return errorResponse(res, 'STORAGE_ERROR', err.message, 502);
      }
      return next(err);
    } finally {
      if (tempPath) {
        await fs.unlink(tempPath).catch(() => undefined);
      }
    }
  },
);

mediaRouter.delete(
  '/records/:recordId/media/:mediaId',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const recordId = Number(req.params.recordId);
      const mediaId = Number(req.params.mediaId);
      if (!Number.isInteger(recordId) || !Number.isInteger(mediaId)) {
        return errorResponse(res, 'NOT_FOUND', 'Media not found.', 404);
      }

      const mediaRow = await prisma.recordMedia.findFirst({
        where: { id: mediaId, recordId },
        include: { record: { select: { userId: true, isRemoved: true } } },
      });

      if (!mediaRow || mediaRow.record.isRemoved) {
        return errorResponse(res, 'NOT_FOUND', 'Media not found.', 404);
      }
      if (mediaRow.record.userId !== req.user!.id && req.user!.role !== 'admin') {
        return errorResponse(res, 'FORBIDDEN', 'You cannot delete this media.', 403);
      }

      await prisma.recordMedia.delete({ where: { id: mediaRow.id } });
      await deleteMediaAsset(
        mediaRow.provider,
        mediaRow.publicId,
        mediaRow.mediaType,
        mediaRow.url.includes('/authenticated/') ? 'authenticated' : 'upload',
      );

      return ok(res, { deleted: true });
    } catch (err) {
      return next(err);
    }
  },
);
