# Hobbyroom — Flask to Node.js + TypeScript Backend Migration Plan

## 1. Migration Strategy (Zero-Data-Loss, Staged Rollout)
1. **Parallel Build First**: Implement the new Node.js + TypeScript + Express + Prisma backend in a new `backend-ts/` directory while keeping the existing Flask `backend/` intact as the reference.
2. **Database Preservation**: Map Prisma 1:1 to the existing 39 PostgreSQL tables (`@@map(...)`) without dropping tables, altering existing data, or running destructive migrations.
3. **Contract Parity**: Reproduce every `/api/v1/*` endpoint, HTTP status code, `{ data, meta }` / `{ error: { code, message } }` envelope, JWT auth flow, and privacy rule so the existing React frontend works without breaking changes.
4. **Verify Before Cutover**: Only after all Vitest + Supertest suites pass against PostgreSQL 18 and the React frontend is verified against the Express server will `backend-ts/` replace `backend/` (and Flask files be retired).

---

## 2. Target Node.js Backend Architecture (`backend-ts/`)
- **Runtime & Language**: Node.js 20/22+, TypeScript (`strict: true`)
- **Web Framework**: Express.js
- **ORM & DB**: Prisma ORM (`@prisma/client`, `prisma`) + PostgreSQL (`pg` / Neon pooled `DATABASE_URL` & direct `DIRECT_DATABASE_URL`)
- **Auth & Security**: `jsonwebtoken`, `bcryptjs` + Node `crypto.scrypt` compatibility helper (so existing Werkzeug `scrypt:`/`pbkdf2:` hashes in Neon can still log in seamlessly!), `helmet`, `cors`, `express-rate-limit`
- **Validation & Logging**: `zod` for request schemas, `pino` + `pino-http` with `redact` rules for `req.headers.authorization` and secrets
- **Media Storage**: `multer` (memory storage, size limits) + `cloudinary` v2 SDK + `sharp` (image integrity & dimensions)
- **Testing**: `vitest` + `supertest`

---

## 3. Complete Database Mapping (39 Existing Tables → Prisma Models)
All existing PostgreSQL tables and column names are preserved via `@map` / `@@map`:

| Domain | PostgreSQL Table | Prisma Model | Key Relations & Constraints |
|---|---|---|---|
| **Users & Social** | `users` | `User` | `email` (unique), `username` (unique), `role`, `is_active`, `is_suspended`, `onboarding_completed` |
| | `user_profiles` | `UserProfile` | `user_id` (unique FK → `User`, `onDelete: Cascade`) |
| | `follows` | `Follow` | `@@unique([follower_id, following_id])` |
| | `blocked_users` | `BlockedUser` | `@@unique([blocker_id, blocked_id])` |
| **Personal Hobbies** | `hobby_spaces` | `HobbySpace` | `user_id` (FK → `User`, `Cascade`), `visibility` (`private` \| `public`), `tags` (`Json`) |
| | `projects` | `Project` | `hobby_space_id` (FK → `HobbySpace`, `Cascade`), `user_id` (FK → `User`, `Cascade`) |
| | `hobby_records` | `HobbyRecord` | `hobby_space_id` (`Cascade`), `project_id` (`SetNull`), `user_id` (`Cascade`), `activity_date` (`Date`) |
| | `record_media` | `RecordMedia` | `record_id` (`Cascade`), `provider`, `public_id`, `url`, `media_type`, `mime_type`, `format`, `file_size`, `width`, `height`, `duration` |
| | `custom_tags` | `CustomTag` | `@@unique([user_id, slug])` |
| | `record_tags` | `RecordTag` | `@@unique([record_id, tag_id])` |
| | `record_likes` | `RecordLike` | `@@unique([record_id, user_id])` |
| | `record_comments` | `RecordComment` | `record_id` (`Cascade`), `author_id` (`Cascade`), self-relation `parent_id` (`Cascade`) |
| | `saved_records` | `SavedRecord` | `@@unique([user_id, record_id])` |
| **Discovery & Communities** | `categories` | `Category` | `name` (unique), `slug` (unique) |
| | `hobbies` | `Hobby` | `category_id` (`Cascade`), `slug` (unique) |
| | `user_hobbies` | `UserHobby` | `@@unique([user_id, hobby_id])` |
| | `communities` | `Community` | `hobby_id` (`Cascade`), `slug` (unique), `created_by` (`SetNull`) |
| | `community_members` | `CommunityMember` | `@@unique([community_id, user_id])` |
| | `community_moderators` | `CommunityModerator` | `@@unique([community_id, user_id])` |
| **Community Posts** | `posts` | `Post` | `author_id` (`Cascade`), `hobby_id` (`SetNull`), `community_id` (`SetNull`), `tags` (`Json`) |
| | `post_media` | `PostMedia` | `post_id` (`Cascade`), Cloudinary metadata columns |
| | `comments` | `Comment` | `post_id` (`Cascade`), `author_id` (`Cascade`), `parent_id` (`Cascade`) |
| | `reactions` | `Reaction` | `@@unique([post_id, user_id])` |
| **Learning Journeys** | `learning_journeys` | `LearningJourney` | `user_id` (`Cascade`), `hobby_space_id` (`SetNull`), `hobby_id` (`SetNull`) |
| | `learning_goals` | `LearningGoal` | `journey_id` (`Cascade`) |
| | `milestones` | `Milestone` | `journey_id` (`Cascade`) |
| | `learning_notes` | `LearningNote` | `journey_id` (`Cascade`), `milestone_id` (`SetNull`) |
| **Challenges & Resources** | `challenges` | `Challenge` | `hobby_id` (`Cascade`), `community_id` (`SetNull`), `slug` (unique), `how_it_works` (`Json`) |
| | `challenge_participants` | `ChallengeParticipant` | `@@unique([challenge_id, user_id])` |
| | `challenge_submissions` | `ChallengeSubmission` | `challenge_id` (`Cascade`), `user_id` (`Cascade`) |
| | `resources` | `Resource` | `author_id` (`Cascade`), `hobby_id` (`Cascade`), `community_id` (`SetNull`) |
| **Saved, Inbox, Notifs, Admin** | `saved_posts` / `saved_resources` / `saved_challenges` | `SavedPost` / `SavedResource` / `SavedChallenge` | Unique pair constraints per `(user_id, target_id)` |
| | `conversations` / `conversation_members` / `messages` | `Conversation` / `ConversationMember` / `Message` | `@@unique([conversation_id, user_id])` |
| | `notifications` | `Notification` | `recipient_id` (`Cascade`), `actor_id` (`SetNull`) |
| | `reports` | `Report` | `reporter_id` (`Cascade`), `reviewed_by` (`SetNull`), `community_id` (`SetNull`) |

**Neon Migration Preservation**:
- `schema.prisma` defines `datasource db { provider = "postgresql"; url = env("DATABASE_URL"); directUrl = env("DIRECT_DATABASE_URL") }`.
- Against an existing Neon database, we verify with `npx prisma db pull` / `npx prisma migrate diff` and baseline with `prisma migrate resolve --applied` rather than running `prisma migrate reset` or dropping tables.

---

## 4. Complete API Inventory (`/api/v1`)
All 99 routes from Flask will be reproduced 1:1 under `/api/v1`:
- **Health**: `GET /api/v1/health`
- **Auth** (`/api/v1/auth`): `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `GET /me`, `POST /onboarding`
- **Users** (`/api/v1/users`): `GET /`, `GET /:username`, `PUT /me/profile`, `PUT /me/hobbies`, `POST|DELETE /:username/follow`, `POST|DELETE /:username/block`, `GET /me/blocked`
- **Hobby Spaces, Projects & Records**:
  - `GET|POST /api/v1/spaces`, `GET /api/v1/spaces/public`, `GET|PUT|DELETE /api/v1/spaces/:id`
  - `GET|POST /api/v1/projects`, `GET|PUT|DELETE /api/v1/projects/:id`
  - `GET|POST /api/v1/records`, `GET|PUT|DELETE /api/v1/records/:id`, `POST|DELETE /api/v1/records/:id/like`, `GET|POST /api/v1/records/:id/comments`
- **Categories, Hobbies & Communities**:
  - `GET /api/v1/categories`, `GET /api/v1/categories/:slug`, `GET /api/v1/hobbies`, `GET /api/v1/hobbies/:slug`
  - `GET /api/v1/communities`, `GET /api/v1/communities/my`, `GET /api/v1/communities/:slug`, `POST|DELETE /api/v1/communities/:slug/join`, `GET /api/v1/communities/:slug/members`
- **Posts & Media**:
  - `POST /api/v1/media/upload`
  - `GET|POST /api/v1/posts`, `GET|PUT|DELETE /api/v1/posts/:id`, `POST|DELETE /api/v1/posts/:id/like`, `GET|POST /api/v1/posts/:id/comments`, `DELETE /api/v1/posts/comments/:commentId`
- **Learning Journeys** (`/api/v1/journeys`): `GET|POST /`, `GET|PUT|DELETE /:id`, `POST /:id/milestones`, `PUT|DELETE /:id/milestones/:milestoneId`, `POST /:id/notes`
- **Challenges, Resources, Saved, Search**:
  - `GET|POST /api/v1/challenges`, `GET /api/v1/challenges/:slug`, `POST|DELETE /api/v1/challenges/:slug/join`, `POST /api/v1/challenges/:slug/submissions`
  - `GET|POST /api/v1/resources`, `DELETE /api/v1/resources/:id`
  - `GET /api/v1/saved`, `POST|DELETE /api/v1/saved/{posts|records|resources|challenges}/:id`
  - `GET /api/v1/search`
- **Inbox, Notifications, Settings, Reports, Admin**:
  - `GET|POST /api/v1/inbox/conversations`, `GET|POST /api/v1/inbox/conversations/:id/messages`
  - `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`
  - `GET|PUT /api/v1/settings`, `PUT /api/v1/settings/password`
  - `POST /api/v1/reports`
  - `GET /api/v1/admin/stats`, `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id/{suspend|restore|role}`, `POST|DELETE /api/v1/admin/categories`, `POST|DELETE /api/v1/admin/hobbies`, `POST /api/v1/admin/communities`, `POST /api/v1/admin/communities/:id/moderators`, `GET /api/v1/admin/reports`, `PATCH /api/v1/admin/reports/:id`

---

## 5. Execution Phases
1. **Phase 1 — Migration Plan** *(Current Stage — Awaiting Review)*
2. **Phase 2 — `backend-ts/` Foundation & Prisma Schema**: Initialize TypeScript, Express, Prisma (`schema.prisma` matching all 39 tables), Pino, Helmet, CORS, Zod, and JWT middleware.
3. **Phase 3 — Route Implementation**: Implement all `/api/v1/*` routes, privacy guards, and Cloudinary upload/cleanup service.
4. **Phase 4 — Verification**: Run Vitest + Supertest against PostgreSQL 18, verify React frontend against the Express server, and run frontend lint/tests/build.
5. **Phase 5 — Cutover & Documentation**: Retire Flask `backend/`, rename/promote TypeScript backend to `backend/`, update Render (`npm ci && npm run build`, `npm start`) and project docs.
