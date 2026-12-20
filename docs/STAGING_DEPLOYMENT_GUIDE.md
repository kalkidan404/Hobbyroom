# Hobbyroom — First Staging Deployment Guide

> **Safety Notice**: This guide targets **staging** only. Do not use production database branches, production Cloudinary folders, or demo seed data in production.

---

## 1. Repository Pre-Flight Checklist
Before connecting GitHub to Render and Vercel, verify:
- [x] `backend/requirements.txt` includes `Flask`, `psycopg[binary]`, `cloudinary`, `gunicorn`, `Pillow`.
- [x] `frontend/package-lock.json` is present for deterministic `npm ci`.
- [x] `frontend/vercel.json` is present with SPA fallback rewrite to `/index.html`.
- [x] `backend/run.py` exports `app = create_app()` for Gunicorn.
- [x] All 3 Alembic migrations are present in `backend/migrations/versions/`:
  - `cb7e77e5851f_initial_schema.py`
  - `7704292cf12a_add_hobbyspace_project_and_hobbyrecord.py`
  - `70857a9edfce_add_cloudinary_media_metadata_columns.py`
- [x] `.gitignore` excludes `.env`, `.env.*`, `backend/instance/`, `backend/uploads/*`, `.venv/`, `node_modules/`, `dist/`.

*(If you haven't initialized Git yet, run `git init`, commit the repository, verify `git status` shows no `.env` or `.db` files, and push to your private GitHub repository.)*

---

## 2. Step 1 — Neon PostgreSQL (Staging Branch)
1. Open your Neon Console and select your project.
2. Create a **staging branch** (e.g., `staging` or `dev`) branched from `main`.
3. Copy **two** connection strings for the `staging` branch:
   - **Pooled connection** (contains `-pooler` in hostname, ends with `?sslmode=require`) → `DATABASE_URL`
   - **Direct connection** (unpooled hostname, ends with `?sslmode=require`) → `DIRECT_DATABASE_URL`
4. Run migrations and verify the schema from your local machine against the **staging** branch (optional pre-deploy check, or run via Render Shell after deploy):
   ```bash
   cd backend
   set FLASK_APP=run.py
   set DATABASE_URL=<NEON_STAGING_POOLED_URL>
   set DIRECT_DATABASE_URL=<NEON_STAGING_DIRECT_URL>
   .\.venv\Scripts\flask db upgrade
   .\.venv\Scripts\flask db current
   .\.venv\Scripts\python verify_db.py
   ```
   Expected output: `70857a9edfce (head)` and `Schema OK (40 tables accessible, alembic revision: 70857a9edfce)`.

---

## 3. Step 2 — Cloudinary (Staging Folder)
1. Log into your Cloudinary Dashboard (use a dedicated staging/dev sub-account or environment).
2. Note your **Cloud Name**, **API Key**, and **API Secret** (never put `CLOUDINARY_API_SECRET` in Vercel).
3. In Render, set `CLOUDINARY_BASE_FOLDER=hobbyroom/dev` so staging uploads are isolated under:
   - `hobbyroom/dev/profiles`
   - `hobbyroom/dev/hobby-spaces`
   - `hobbyroom/dev/records`
   - `hobbyroom/dev/projects`
   - `hobbyroom/dev/communities`

---

## 4. Step 3 — Render (Backend Web Service)
Create a new **Web Service** on Render connected to your GitHub repo:

| Setting | Value |
|---|---|
| **Root Directory** | `backend` |
| **Runtime** | `Python 3` (`3.11.x`) |
| **Build Command** | `pip install -r requirements.txt` |
| **Pre-Deploy Command** *(if enabled)* | `flask --app run db upgrade` |
| **Start Command** | `gunicorn -w 1 -b 0.0.0.0:$PORT run:app` |
| **Health Check Path** | `/api/v1/health` |

*(Note: `-w 1` is recommended for initial staging on Render's free/starter tier so in-memory `Flask-Limiter` state stays consistent in a single worker process.)*

### Render Environment Variables (Staging)
| Variable | Value / Description |
|---|---|
| `FLASK_ENV` | `production` |
| `FLASK_APP` | `run.py` |
| `SECRET_KEY` | Generate a 32+ character random string |
| `JWT_SECRET_KEY` | Generate a different 32+ character random string |
| `DATABASE_URL` | `<NEON_STAGING_POOLED_URL>` |
| `DIRECT_DATABASE_URL` | `<NEON_STAGING_DIRECT_URL>` |
| `DB_SSLMODE` | `require` |
| `DB_POOL_SIZE` | `5` |
| `DB_MAX_OVERFLOW` | `10` |
| `CORS_ORIGINS` | `https://<your-vercel-staging-domain>.vercel.app` |
| `STORAGE_PROVIDER` | `cloudinary` |
| `CLOUDINARY_CLOUD_NAME` | `<YOUR_CLOUDINARY_CLOUD_NAME>` |
| `CLOUDINARY_API_KEY` | `<YOUR_CLOUDINARY_API_KEY>` |
| `CLOUDINARY_API_SECRET` | `<YOUR_CLOUDINARY_API_SECRET>` |
| `CLOUDINARY_BASE_FOLDER` | `hobbyroom/dev` |
| `ALLOW_DEMO_SEED` | `false` *(set `true` temporarily only if you want demo data on staging)* |

After the first Render deploy succeeds, open the **Render Shell** and run:
```bash
flask --app run db upgrade
python verify_db.py
```

---

## 5. Step 4 — Vercel (Frontend Static / SPA)
Import the same GitHub repository in Vercel:

| Setting | Value |
|---|---|
| **Root Directory** | `frontend` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |

### Vercel Environment Variables
Set for **Preview / Staging** (separate from Production):
- `VITE_API_BASE_URL` = `https://<your-render-staging-service>.onrender.com/api/v1`

Verify `frontend/vercel.json` is deployed so direct navigation to `/my-hobbies`, `/explore`, or `/login` rewrites to `/index.html`.

---

## 6. Step 5 — Staging Verification Procedure
1. **Health Check**: `GET https://<render-staging>/api/v1/health` → `{ "data": { "service": "hobbyroom-api", "status": "healthy" } }`.
2. **CORS & Auth**: Open the Vercel staging URL, register a new user, complete onboarding, and verify no CORS errors in browser DevTools.
3. **Hobby Spaces & Privacy**: Create a private Hobby Space (`Building Mechanical Keyboards`) and a private Record; verify in an incognito window that direct API access returns `403` and the space does not appear on your public profile.
4. **Cloudinary Upload & Cleanup**:
   - Attach an image to a Record; confirm upload progress bar completes and the returned URL starts with `https://res.cloudinary.com/<cloud>/.../hobbyroom/dev/records/...`.
   - Delete the Record and confirm the asset is removed from your Cloudinary Media Library under `hobbyroom/dev/records`.
5. **SPA Routing**: Refresh `/my-hobbies` and `/explore` in the browser and confirm Vercel serves the app without 404s.
