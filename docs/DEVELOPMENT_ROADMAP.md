# Development Roadmap (Revised)

1. **Stage 1 — Audit**: Inspect existing codebase, models, routes, and UI.
2. **Stage 2 — Documentation Update**: Align all docs with Hobby Spaces, Records, Projects, and multi-level privacy.
3. **Stage 3 — Backend & Database Evolution**: Add `HobbySpace`, `HobbyRecord`, `RecordMedia`, `CustomTag`, `RecordTag`, `Project`, `RecordLike`, `RecordComment`, `SavedRecord` + Alembic migration + API routes + privacy enforcement + seed data.
4. **Stage 4 — Frontend Redesign**: Update navigation (`My Hobbies` primary), build `MyHobbiesPage`, `HobbySpaceDetailPage`, `RecordDetailPage`, `ProjectDetailPage`, `CreateRecordModal`, `CreateSpaceModal`, and update `HomePage`, `ExplorePage`, and `ProfilePage`.
5. **Stage 5 — Integration & Testing**: Test custom Hobby Spaces, Records, media attachments, Projects, multi-level privacy (`403` on private), and public discovery.
6. **Stage 6 — Final Audit**: Run `pytest`, `vitest`, `tsc --noEmit`, `vite build`, and verify database migrations.
