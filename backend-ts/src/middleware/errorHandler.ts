import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger, redactSecrets } from '../lib/logger.js';
import { AppError, errorResponse } from '../utils/responses.js';

export function notFoundHandler(_req: Request, res: Response) {
  return errorResponse(res, 'NOT_FOUND', 'The requested resource was not found.', 404);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof AppError) {
    return errorResponse(res, err.code, err.message, err.statusCode, err.details);
  }

  if (err instanceof ZodError) {
    return errorResponse(res, 'VALIDATION_ERROR', err.errors[0]?.message || 'Validation failed.', 400);
  }

  const name = err instanceof Error ? err.name : 'Error';
  const rawMessage = err instanceof Error ? err.message : String(err);
  logger.error({ errName: name, message: redactSecrets(rawMessage) }, 'Unhandled server error');

  return errorResponse(res, 'INTERNAL_ERROR', 'An unexpected server error occurred.', 500);
}
