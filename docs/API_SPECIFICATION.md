# API Specification (`/api/v1`)

## New & Revised Personal Documentation Endpoints

### 1. Hobby Spaces (`/api/v1/spaces`)
- `GET /spaces` — List current user's Hobby Spaces (`?visibility=all|private|public`).
- `POST /spaces` — Create a Hobby Space with any custom hobby name, description, cover, icon, start date, tags, and privacy (`private` | `public`).
- `GET /spaces/public` — Discover public Hobby Spaces (`?q=&tag=`).
- `GET /spaces/<id>` — Get Hobby Space detail (enforces owner or `visibility == 'public'`).
- `PUT /spaces/<id>` & `DELETE /spaces/<id>` — Update / delete own Hobby Space.

### 2. Records (`/api/v1/records`)
- `GET /records` — List records (`?space_id=&project_id=&tag=&q=&scope=mine|public|following`). Private records are returned **only** to their owner.
- `POST /records` — Create a record inside a Hobby Space (title, notes, date, record_type, external_link, project_id, media, custom_tags, visibility).
- `GET /records/<id>` — Get record detail (returns `403` if private and caller is not owner).
- `PUT /records/<id>` & `DELETE /records/<id>` — Update / delete own record.
- `POST /records/<id>/like` & `DELETE /records/<id>/like` — Like / unlike public record.
- `GET /records/<id>/comments` & `POST /records/<id>/comments` — List / create comment or reply.
- `POST /saved/records/<id>` & `DELETE /saved/records/<id>` — Save / unsave public record.

### 3. Projects (`/api/v1/projects`)
- `GET /projects` — List projects (`?space_id=&scope=mine|public`).
- `POST /projects` — Create an optional project inside a Hobby Space.
- `GET /projects/<id>` — Get project detail with its authorized records.
- `PUT /projects/<id>` & `DELETE /projects/<id>` — Update / delete own project.

## Media Upload Endpoint
- `POST /api/v1/media/upload` — Authenticated multipart upload (`file` + optional `folder`: `records`, `profiles`, `hobby-spaces`, `projects`, `communities`). Validates size, MIME, extension, and image integrity; uploads to Cloudinary (`STORAGE_PROVIDER=cloudinary`) or local storage and returns `{ provider, public_id, url, media_type, mime_type, format, file_size, width, height, duration }`.

## Preserved Endpoints
All existing endpoints under `/auth`, `/users`, `/categories`, `/hobbies`, `/communities`, `/posts`, `/media`, `/journeys`, `/challenges`, `/resources`, `/saved`, `/inbox`, `/notifications`, `/settings`, `/reports`, and `/admin` remain functional and backward-compatible.
