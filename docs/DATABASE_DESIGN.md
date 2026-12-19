# Database Design (PostgreSQL)

## 1. Personal Documentation Entities (New / Evolved)
- **`hobby_spaces`**: `id`, `user_id` (FK `users.id`), `name`, `slug`, `description`, `cover_url`, `icon`, `started_at`, `visibility` (`private` | `public`), `tags` (JSON), `created_at`, `updated_at`.
- **`projects`**: `id`, `hobby_space_id` (FK `hobby_spaces.id`), `user_id` (FK `users.id`), `title`, `description`, `cover_url`, `status` (`active` | `completed` | `paused`), `visibility` (`private` | `public`), `created_at`, `updated_at`.
- **`hobby_records`**: `id`, `hobby_space_id` (FK `hobby_spaces.id`), `project_id` (FK `projects.id`, nullable), `user_id` (FK `users.id`), `title`, `notes`, `record_type` (nullable), `external_link` (nullable), `activity_date`, `visibility` (`private` | `public`), `is_removed`, `created_at`, `updated_at`.
- **`record_media`**: `id`, `record_id` (FK `hobby_records.id`), `provider` (`local` | `cloudinary`), `public_id`, `media_type` (`image` | `video`), `url`, `mime_type`, `format`, `file_size`, `width`, `height`, `duration`, `sort_order`, `created_at`.
- **`custom_tags`**: `id`, `user_id` (FK `users.id`), `name`, `slug`, `created_at`. Unique `(user_id, slug)`.
- **`record_tags`**: `id`, `record_id` (FK `hobby_records.id`), `tag_id` (FK `custom_tags.id`). Unique `(record_id, tag_id)`.
- **`record_likes`**: `id`, `record_id` (FK `hobby_records.id`), `user_id` (FK `users.id`), `created_at`. Unique `(record_id, user_id)`.
- **`record_comments`**: `id`, `record_id` (FK `hobby_records.id`), `author_id` (FK `users.id`), `parent_id` (FK `record_comments.id`, nullable), `body`, `is_removed`, `created_at`, `updated_at`.
- **`saved_records`**: `id`, `user_id` (FK `users.id`), `record_id` (FK `hobby_records.id`), `created_at`. Unique `(user_id, record_id)`.

## 2. Preserved Social, Community & Learning Entities
- **Users & Profiles**: `users`, `user_profiles`, `follows`, `blocked_users`.
- **Discovery Suggestions & Communities**: `categories`, `hobbies`, `user_hobbies`, `communities`, `community_members`, `community_moderators`.
- **Community Posts & Media**: `posts`, `post_media`, `comments`, `reactions`, `saved_posts`.
- **Optional Structured Journeys**: `learning_journeys` (optionally linked to `hobby_space_id`), `learning_goals`, `milestones`, `learning_notes`.
- **Challenges & Resources**: `challenges`, `challenge_participants`, `challenge_submissions`, `resources`, `saved_resources`, `saved_challenges`.
- **Messaging, Notifications & Moderation**: `conversations`, `conversation_members`, `messages`, `notifications`, `reports`.

## 3. PostgreSQL & Neon Compatibility
- **Dual Connection Support**:
  - `DATABASE_URL`: Used by the running Flask application (`SQLALCHEMY_DATABASE_URI`), intended for Neon's **pooled** (`-pooler`) connection string.
  - `DIRECT_DATABASE_URL`: Used by Alembic / Flask-Migrate (`migrations/env.py`), intended for Neon's **direct** (unpooled) connection string for reliable DDL locking. Falls back to `DATABASE_URL` when unset.
- **URL Normalization**: `config.py` (`normalize_database_url`) automatically converts `postgres://` and `postgresql://` connection strings to `postgresql+psycopg://` for `psycopg` v3.
- **Connection Pooling**: For PostgreSQL, `SQLALCHEMY_ENGINE_OPTIONS` enables `pool_pre_ping=True`, `pool_recycle=300`, `pool_size=5`, and `max_overflow=10` to handle Neon serverless auto-suspend cleanly.
- **SSL**: Supports `sslmode=require` in `DATABASE_URL` / `DIRECT_DATABASE_URL` or via `DB_SSLMODE=require`.
- **Connection Verification**: `backend/verify_db.py` safely checks `SELECT version()`, schema table presence, and `alembic_version` without exposing credentials.
- **Cascades & Integrity**: `User` relationships include `cascade="all, delete-orphan", passive_deletes=True` alongside database-level `ON DELETE CASCADE` / `ON DELETE SET NULL`.

## 4. Migrations & Downgrade Behavior
- **Migration Chain**:
  1. `cb7e77e5851f_initial_schema.py` — Creates core user, community, post, learning journey, messaging, notification, challenge, resource, saved, and report tables.
  2. `7704292cf12a_add_hobbyspace_project_and_hobbyrecord.py` — Adds `hobby_spaces`, `projects`, `hobby_records`, `record_media`, `custom_tags`, `record_tags`, `record_likes`, `record_comments`, `saved_records`, and `learning_journeys.hobby_space_id`.
- **Downgrade Warning**: `flask db downgrade base` drops all tables and data. Always take a Neon branch snapshot or `pg_dump` before running downgrades in production.
- **Users & Profiles**: `users`, `user_profiles`, `follows`, `blocked_users`.
- **Discovery Suggestions & Communities**: `categories`, `hobbies`, `user_hobbies`, `communities`, `community_members`, `community_moderators`.
- **Community Posts & Media**: `posts`, `post_media`, `comments`, `reactions`, `saved_posts`.
- **Optional Structured Journeys**: `learning_journeys` (optionally linked to `hobby_space_id`), `learning_goals`, `milestones`, `learning_notes`.
- **Challenges & Resources**: `challenges`, `challenge_participants`, `challenge_submissions`, `resources`, `saved_resources`, `saved_challenges`.
- **Messaging, Notifications & Moderation**: `conversations`, `conversation_members`, `messages`, `notifications`, `reports`.
