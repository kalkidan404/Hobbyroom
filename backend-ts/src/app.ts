import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { config } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { challengesResourcesRouter } from './routes/challengesResources.js';
import { communitiesRouter } from './routes/communities.js';
import { hobbiesRouter } from './routes/hobbies.js';
import { inboxRouter } from './routes/inbox.js';
import { journeysRouter } from './routes/journeys.js';
import { mediaRouter } from './routes/media.js';
import { notificationsRouter } from './routes/notifications.js';
import { postsRouter } from './routes/posts.js';
import { reportsRouter } from './routes/reports.js';
import { savedRouter } from './routes/saved.js';
import { spacesRouter } from './routes/spaces.js';
import { usersRouter } from './routes/users.js';
import { ok } from './utils/responses.js';

export function createApp(customCorsOrigins?: string[]) {
  const app = express();
  const allowedOrigins = customCorsOrigins ?? config.corsOrigins;

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    '/api',
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.includes(normalized)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (!config.isTest) {
    app.use(pinoHttp({ logger }));
    app.use(
      '/api',
      rateLimit({
        windowMs: 60 * 1000,
        max: 300,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
  }

  app.get('/api/v1/health', (_req, res) => {
    return ok(res, { status: 'healthy', service: 'hobbyroom-api', runtime: 'node-ts' });
  });

  app.get('/api/v1/health/db', async (_req, res, next) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return ok(res, { status: 'healthy', database: 'connected' });
    } catch (err) {
      return next(err);
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/journeys', journeysRouter);
  app.use('/api/v1', challengesResourcesRouter);
  app.use('/api/v1', communitiesRouter);
  app.use('/api/v1', hobbiesRouter);
  app.use('/api/v1', inboxRouter);
  app.use('/api/v1', mediaRouter);
  app.use('/api/v1', notificationsRouter);
  app.use('/api/v1', postsRouter);
  app.use('/api/v1', reportsRouter);
  app.use('/api/v1', savedRouter);
  app.use('/api/v1', spacesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
