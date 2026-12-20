import type { NextFunction, Request, Response } from 'express';
import type { User } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { verifyToken } from '../lib/jwt.js';
import { errorResponse } from '../utils/responses.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
) {
  const token = extractBearerToken(req);
  if (!token) return next();

  try {
    const payload = verifyToken(token);
    if (payload.type === 'access' && payload.sub) {
      const user = await prisma.user.findUnique({ where: { id: Number(payload.sub) } });
      if (user && user.isActive && !user.isSuspended) {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid optional tokens
  }
  return next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const token = extractBearerToken(req);
  if (!token) {
    return errorResponse(res, 'UNAUTHORIZED', 'Authentication required.', 401);
  }

  try {
    const payload = verifyToken(token);
    if (payload.type !== 'access' || !payload.sub) {
      return errorResponse(res, 'UNAUTHORIZED', 'Invalid authentication token.', 401);
    }
    const user = await prisma.user.findUnique({ where: { id: Number(payload.sub) } });
    if (!user || !user.isActive) {
      return errorResponse(res, 'UNAUTHORIZED', 'Authentication required.', 401);
    }
    if (user.isSuspended) {
      return errorResponse(res, 'ACCOUNT_SUSPENDED', 'This account has been suspended.', 403);
    }
    req.user = user;
    return next();
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'TokenExpiredError') {
      return errorResponse(res, 'TOKEN_EXPIRED', 'Authentication token has expired.', 401);
    }
    return errorResponse(res, 'UNAUTHORIZED', 'Invalid authentication token.', 401);
  }
}

export function requireRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return errorResponse(res, 'UNAUTHORIZED', 'Authentication required.', 401);
    }
    if (!roles.includes(req.user.role)) {
      return errorResponse(res, 'FORBIDDEN', 'Insufficient permissions.', 403);
    }
    return next();
  };
}
