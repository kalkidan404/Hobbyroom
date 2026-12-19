# UI Implementation Guide

## 1. Preserved Visual Identity
All Figma design tokens (`#f0d9e4` canvas, `#fff8fb` paper, `#4a3f4b` plum, `#c1a0ac` decant, `#806c79` moon, `#16131f` night, `#ddc4d0` edge, `#f6e7ee` wash), `Fraunces` editorial headings, `DM Sans` body copy, and light/dark theme support are preserved.

## 2. Revised Information Architecture
Primary sidebar navigation centers personal documentation:
1. **Home** (`/home`) — Personal Hobby Spaces & recent records alongside followed creators' public records and community activity.
2. **My Hobbies** (`/my-hobbies`) — Personal workspace: Hobby Space cards, `+ New Hobby Space`, recent records archive, recently updated projects.
3. **Explore** (`/explore`) — Discover public Hobby Spaces, public Records, Projects, Creators, and Communities.
4. **Communities** (`/my-communities`) — Shared community rooms separate from personal Hobby Spaces.
5. **Inbox** (`/inbox`) — 1:1 direct messaging.
6. **Notifications** (`/notifications`) — Activity & replies.

Individual **Hobby Space** (`/my-hobbies/:spaceId`) feels like a calm personal journal/archive with tabs: `Overview`, `Records`, `Projects`, `Goals & Milestones` (optional), and `Settings`, with effortless `+ Add Record`.
