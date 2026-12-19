# Functional & Non-Functional Requirements

## 1. Personal Documentation (Foundation)
- **Hobby Spaces**:
  - Users can create, edit, and delete multiple Hobby Spaces with completely custom hobby names (predefined categories/hobbies serve only as optional discovery suggestions).
  - Fields: `name`, `description`, `cover_url`, `icon`, `started_at`, `tags`, `visibility` (`private` | `public`).
- **Records**:
  - First-class, independent documentation entries inside a Hobby Space; no mandatory progress form or forced social publishing.
  - Fields: `title`, `notes`, `activity_date`, `record_type` (optional, e.g., `practice`, `creation`, `reflection`, `experiment`, `discovery`), `external_link`, `media` (images/videos), `custom_tags`, optional `project_id`, `visibility` (`private` | `public`).
- **Projects (Optional)**:
  - Belong to a Hobby Space and group related records.
  - Fields: `title`, `description`, `cover_url`, `status` (`active` | `completed` | `paused`), `visibility` (`private` | `public`).
- **Flexible Organization**:
  - Custom tags created by users on Hobby Spaces and Records.
  - Optional Learning Journeys / Goals & Milestones remain available without forcing streaks, timers, or completion percentages.

## 2. Multi-Level Privacy (Backend-Enforced)
- **Profile privacy**: `public`, `followers`, `private`.
- **Hobby Space privacy**: `private` or `public`.
- **Project privacy**: `private` or `public`.
- **Record privacy**: `private` or `public`.
- A public profile **never** exposes private Hobby Spaces, private Projects, or private Records. Direct URL/API requests to private resources return `403 Forbidden`.

## 3. Social, Discovery & Communities
- **Explore**: Discover public Hobby Spaces, public Records, Projects, Creators, and Communities (including custom hobbies).
- **Record Interactions**: Like, comment, nested reply, save, share, and report public records.
- **Communities**: Dedicated shared spaces separate from personal Hobby Spaces (join/leave, feed, discussions, members, resources, challenges).
- **Messaging & Notifications**: 1:1 private conversations with media attachments, read/unread state, blocking, and notifications.
- **Administration**: Manage users, categories/hobbies (suggestions), communities, and moderation reports.
