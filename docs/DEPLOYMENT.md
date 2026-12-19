# Deployment Guide (Neon PostgreSQL + Flask + React)

## 1. Environment Variables
Configure the following in production (never commit `.env` files or log connection strings):
- `FLASK_ENV=production`
- `SECRET_KEY` (32+ random bytes)
- `JWT_SECRET_KEY` (32+ random bytes)
- `DATABASE_URL` — Neon **pooled** PostgreSQL connection string (`-pooler` hostname, `?sslmode=require`), used by the running Flask application.
- `DIRECT_DATABASE_URL` — Neon **direct** (unpooled) PostgreSQL connection string (`?sslmode=require`), used by Alembic / Flask-Migrate (`migrations/env.py`).
- `DB_SSLMODE=require`
- `DB_POOL_SIZE=5`
- `DB_MAX_OVERFLOW=10`
- `ALLOW_DEMO_SEED=false`
- `CORS_ORIGINS=https://your-frontend-domain.com`
- `UPLOAD_FOLDER=uploads`
- `MAX_CONTENT_LENGTH=16777216`
- `STORAGE_PROVIDER=cloudinary` (use `local` only for local dev)
- `CLOUDINARY_CLOUD_NAME=`
- `CLOUDINARY_API_KEY=`
- `CLOUDINARY_API_SECRET=` (backend-only, never expose to frontend)
- `CLOUDINARY_BASE_FOLDER=hobbyroom/prod` (`hobbyroom/dev` for staging/dev)
- `VITE_API_BASE_URL=https://your-api-domain.com/api/v1`

## 2. Environment Separation
1. **Local Development**:
   - Uses local PostgreSQL (`postgresql://hobbyroom:hobbyroom@localhost:5432/hobbyroom`) or the default SQLite fallback (`backend/instance/hobbyroom.db`).
   - Safe for running `seed.py` and `pytest`.
2. **Neon Development Branch**:
   - Create a separate Neon branch (e.g., `dev`) from `main`.
   - Point your local/staging `.env` `DATABASE_URL` and `DIRECT_DATABASE_URL` to the `dev` branch endpoints so schema tests and development never touch production data.
   - Never set `TEST_DATABASE_URL` to a production or shared branch (`TestConfig` drops and recreates tables during tests).
3. **Neon Production Branch**:
   - Uses Neon `main` branch credentials stored exclusively in your hosting provider's secret manager.
   - `FLASK_ENV=production` and `ALLOW_DEMO_SEED=false` prevent `seed.py` from inserting demo accounts.

## 3. Neon Database Verification & Migrations
1. Verify connectivity and schema safely (passwords are redacted):
   ```bash
   cd backend
   python verify_db.py
   ```
2. Check current migration revision and apply pending migrations (automatically uses `DIRECT_DATABASE_URL` if set):
   ```bash
   cd backend
   flask db current
   flask db upgrade
   ```
3. **Backup & Migration Safety**: Create a Neon branch snapshot before running `flask db upgrade` or `pg_dump` in production.

## 4. Backend & Frontend Production Build
```bash
# Backend
cd backend && gunicorn -w 4 -b 0.0.0.0:5000 run:app

# Frontend
cd frontend && npm ci && npm run build
```
