# Testing Strategy

## 1. Backend (`pytest`)
- Existing auth, community, post, media upload, journey, messaging, and admin tests.
- New tests for:
  - Creating custom Hobby Spaces (arbitrary hobby names without admin approval).
  - Creating Records with media, custom tags, and optional Project association.
  - Multi-level privacy enforcement: public profile does not expose private Hobby Spaces, private Projects, or private Records (`403 Forbidden` on direct API access).
  - Public Record likes, comments, replies, and saving.
  - Public discovery (`/spaces/public`, `/records?scope=public`, `/projects?scope=public`).

## 2. Frontend (`vitest` + `tsc --noEmit` + `vite build`)
- UI primitive and component tests.
- TypeScript strict check and production bundle build.
