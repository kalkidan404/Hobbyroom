import type { Response } from 'express';

export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode = 400,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function ok(res: Response, data: unknown, status = 200, meta?: Record<string, unknown>) {
  const payload: Record<string, unknown> = { data };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(status).json(payload);
}

export function created(res: Response, data: unknown) {
  return ok(res, data, 201);
}

export function errorResponse(
  res: Response,
  code: string,
  message: string,
  status = 400,
  details?: Record<string, unknown>,
) {
  const payload: { error: { code: string; message: string; details?: Record<string, unknown> } } = {
    error: { code, message },
  };
  if (details) {
    payload.error.details = details;
  }
  return res.status(status).json(payload);
}
