import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseCorsOrigins } from '../src/config/env.js';
import { signAccessToken, verifyToken } from '../src/lib/jwt.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';

describe('Backend TS Foundation', () => {
  const app = createApp(['https://hobbyroom.vercel.app', 'http://localhost:5173']);

  it('GET /api/v1/health returns healthy envelope and security headers', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      status: 'healthy',
      service: 'hobbyroom-api',
      runtime: 'node-ts',
    });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('handles CORS preflight and GET for allowed origin and blocks unknown origin', async () => {
    const origins = parseCorsOrigins('https://hobbyroom.vercel.app/, http://localhost:5173');
    expect(origins).toEqual(['https://hobbyroom.vercel.app', 'http://localhost:5173']);

    const preflight = await request(app)
      .options('/api/v1/health')
      .set('Origin', 'https://hobbyroom.vercel.app')
      .set('Access-Control-Request-Method', 'GET');
    expect([200, 204]).toContain(preflight.status);
    expect(preflight.headers['access-control-allow-origin']).toBe('https://hobbyroom.vercel.app');
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');

    const disallowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');
    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('verifies bcrypt and legacy Werkzeug scrypt & pbkdf2 password hashes', async () => {
    const bcryptHash = await hashPassword('Hobbyroom123!');
    expect(await verifyPassword('Hobbyroom123!', bcryptHash)).toBe(true);
    expect(await verifyPassword('wrong', bcryptHash)).toBe(false);

    // Simulate Werkzeug scrypt hash
    const salt = 'testsalt12345678';
    const scryptDerived = crypto.scryptSync('Hobbyroom123!', salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
    const werkzeugScrypt = `scrypt:32768:8:1$${salt}$${scryptDerived.toString('hex')}`;
    expect(await verifyPassword('Hobbyroom123!', werkzeugScrypt)).toBe(true);
    expect(await verifyPassword('wrong', werkzeugScrypt)).toBe(false);

    // Simulate Werkzeug pbkdf2:sha256 hash
    const pbkdf2Derived = crypto.pbkdf2Sync('Hobbyroom123!', salt, 1000, 32, 'sha256');
    const werkzeugPbkdf2 = `pbkdf2:sha256:1000$${salt}$${pbkdf2Derived.toString('hex')}`;
    expect(await verifyPassword('Hobbyroom123!', werkzeugPbkdf2)).toBe(true);
  });

  it('signs and verifies JWT access tokens with string sub', () => {
    const token = signAccessToken(42);
    const decoded = verifyToken(token);
    expect(decoded.sub).toBe('42');
    expect(decoded.type).toBe('access');
  });

  it('connects to PostgreSQL via Prisma and queries existing schema tables', async () => {
    if (!process.env.DATABASE_URL?.startsWith('postgres')) {
      return;
    }
    const dbHealth = await request(app).get('/api/v1/health/db');
    expect(dbHealth.status).toBe(200);
    expect(dbHealth.body.data.database).toBe('connected');

    // Verify Prisma can query seeded tables created by Alembic migrations
    const [categoriesCount, hobbiesCount, spacesCount, recordsCount] = await Promise.all([
      prisma.category.count(),
      prisma.hobby.count(),
      prisma.hobbySpace.count(),
      prisma.hobbyRecord.count(),
    ]);
    expect(categoriesCount).toBeGreaterThanOrEqual(11);
    expect(hobbiesCount).toBeGreaterThanOrEqual(13);
    expect(spacesCount).toBeGreaterThanOrEqual(3);
    expect(recordsCount).toBeGreaterThanOrEqual(4);
  });
});
