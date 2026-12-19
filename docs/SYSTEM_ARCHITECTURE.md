# System Architecture

Hobbyroom uses a decoupled React + TypeScript + Tailwind CSS frontend communicating with a Python Flask + SQLAlchemy + PostgreSQL REST API.

## Architectural Layers
1. **Personal Documentation Core**: `HobbySpace`, `HobbyRecord`, `RecordMedia`, `CustomTag`, `Project` with strict multi-level privacy (`profile`, `space`, `project`, `record`) enforced in the Flask route/service layer.
2. **Optional Organization**: `LearningJourney` / `LearningGoal` / `Milestone` (opt-in, never forced) and `Project` groupings.
3. **Social & Community Layer**: Public discovery (`Explore`), `RecordLike` / `RecordComment` / `SavedRecord`, `Community` spaces (separate from personal `HobbySpace`), 1:1 `Inbox`, `Notifications`, `Challenges`, `ResourceLibrary`, and `Admin`/`Moderation`.
4. **Media Storage**: Validated multipart uploads saved via `MediaStorageService` (`local` `/uploads/` in dev, S3-compatible in production) — never stored as DB BLOBs.
