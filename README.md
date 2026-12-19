# Hobbyroom — Make things. Grow together.

**Your hobbies deserve a place of their own.**

Hobbyroom is a personal hobby documentation and discovery platform where people create personal **Hobby Spaces** for any hobby, document their work and learning through **Records**, optionally organize work into **Projects**, keep everything private or share selected work publicly, and connect with peers and communities.

## Tech Stack
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Axios, Lucide React
- **Backend**: Python 3.11, Flask, Flask-SQLAlchemy, Flask-Migrate, Flask-JWT-Extended, Flask-CORS, Flask-Limiter
- **Database**: PostgreSQL (Neon PostgreSQL ready; SQLite supported for local fallback)

## Quick Start (Local Development or Neon Branch)
1. **Configure Environment**: Copy `.env.example` to `.env` and set `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct) for Neon or local PostgreSQL. Never commit `.env`.
2. **Backend**:
   ```bash
   cd backend
   .\.venv\Scripts\flask db upgrade
   .\.venv\Scripts\python verify_db.py
   .\.venv\Scripts\python seed.py   # dev demo data only
   .\.venv\Scripts\python run.py
   ```
3. **Frontend**: `cd frontend && npm install && npm run dev`
4. **Demo Account (dev seed only)**: `maya@hobbyroom.app` / `Hobbyroom123!` (Admin: `admin@hobbyroom.app` / `Hobbyroom123!`)
