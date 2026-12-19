from datetime import date
from flask import Blueprint, request
from sqlalchemy import or_
from app.extensions import db
from app.middleware.auth import active_user_required, get_optional_current_user
from app.models.hobby_space import (
    CustomTag,
    HobbyRecord,
    HobbySpace,
    Project,
    RecordComment,
    RecordLike,
    RecordMedia,
    RecordTag,
    SavedRecord,
)
from app.models.user import BlockedUser, Follow, User
from app.services.notifications import create_notification
from app.services.storage import delete_media_asset
from app.utils.responses import created, error, ok, paginate_query
from app.utils.validators import slugify

spaces_bp = Blueprint("spaces", __name__, url_prefix="/api/v1")


def _parse_date(val: str | None) -> date:
    if not val:
        return date.today()
    try:
        return date.fromisoformat(val)
    except ValueError:
        return date.today()


def _can_view_space(space: HobbySpace, current: User | None) -> bool:
    if current and current.id == space.user_id:
        return True
    return space.visibility == "public"


def _can_view_project(project: Project, current: User | None) -> bool:
    if current and current.id == project.user_id:
        return True
    if project.visibility != "public":
        return False
    return project.hobby_space is not None and project.hobby_space.visibility == "public"


def _can_view_record(record: HobbyRecord, current: User | None) -> bool:
    if record.is_removed:
        return False
    if current and current.id == record.user_id:
        return True
    if record.visibility != "public":
        return False
    # A record in a private space is not publicly exposed unless space is also public
    if record.hobby_space and record.hobby_space.visibility != "public":
        return False
    return True


def _serialize_record(record: HobbyRecord, current: User | None) -> dict:
    liked_by_me = False
    saved_by_me = False
    if current:
        liked_by_me = (
            RecordLike.query.filter_by(record_id=record.id, user_id=current.id).first()
            is not None
        )
        saved_by_me = (
            SavedRecord.query.filter_by(record_id=record.id, user_id=current.id).first()
            is not None
        )
    tags = [rt.tag.name for rt in record.record_tags if rt.tag is not None]
    return {
        "id": record.id,
        "hobby_space_id": record.hobby_space_id,
        "hobby_space_name": record.hobby_space.name if record.hobby_space else None,
        "project_id": record.project_id,
        "project_title": record.project.title if record.project else None,
        "user_id": record.user_id,
        "author": record.owner.to_summary() if record.owner else None,
        "title": record.title,
        "notes": record.notes,
        "record_type": record.record_type,
        "external_link": record.external_link,
        "activity_date": record.activity_date.isoformat() if record.activity_date else None,
        "visibility": record.visibility,
        "tags": tags,
        "media": [m.to_dict() for m in record.media],
        "like_count": len(record.likes),
        "comment_count": sum(1 for c in record.comments if not c.is_removed),
        "liked_by_me": liked_by_me,
        "saved_by_me": saved_by_me,
        "is_owner": current is not None and current.id == record.user_id,
        "created_at": record.created_at.isoformat(),
        "updated_at": record.updated_at.isoformat(),
    }


def _serialize_comment(c: RecordComment) -> dict:
    return {
        "id": c.id,
        "record_id": c.record_id,
        "parent_id": c.parent_id,
        "author": c.author.to_summary() if c.author else None,
        "body": c.body,
        "created_at": c.created_at.isoformat(),
        "replies": [_serialize_comment(r) for r in c.replies if not r.is_removed],
    }


def _sync_record_tags(record: HobbyRecord, user_id: int, raw_tags) -> None:
    RecordTag.query.filter_by(record_id=record.id).delete()
    if isinstance(raw_tags, str):
        names = [t.strip().lstrip("#") for t in raw_tags.split(",") if t.strip()]
    else:
        names = [str(t).strip().lstrip("#") for t in (raw_tags or []) if str(t).strip()]

    seen = set()
    for name in names[:12]:
        slug = slugify(name)
        if slug in seen:
            continue
        seen.add(slug)
        tag = CustomTag.query.filter_by(user_id=user_id, slug=slug).first()
        if not tag:
            tag = CustomTag(user_id=user_id, name=name[:64], slug=slug)
            db.session.add(tag)
            db.session.flush()
        db.session.add(RecordTag(record_id=record.id, tag_id=tag.id))


# -------------------- HOBBY SPACES --------------------


@spaces_bp.get("/spaces")
@active_user_required
def list_my_spaces(user: User):
    visibility = (request.args.get("visibility") or "all").strip()
    query = HobbySpace.query.filter_by(user_id=user.id)
    if visibility in {"private", "public"}:
        query = query.filter_by(visibility=visibility)
    spaces = query.order_by(HobbySpace.updated_at.desc()).all()
    return ok([s.to_dict(current_user_id=user.id) for s in spaces])


@spaces_bp.get("/spaces/public")
def list_public_spaces():
    current = get_optional_current_user()
    q = (request.args.get("q") or "").strip()
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 18, type=int)

    query = HobbySpace.query.filter_by(visibility="public")
    if q:
        like_q = f"%{q}%"
        query = query.filter(
            or_(HobbySpace.name.ilike(like_q), HobbySpace.description.ilike(like_q))
        )
    items, meta = paginate_query(query.order_by(HobbySpace.updated_at.desc()), page, per_page)
    return ok(
        [s.to_dict(current_user_id=current.id if current else None) for s in items],
        meta=meta,
    )


@spaces_bp.post("/spaces")
@active_user_required
def create_space(user: User):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return error("VALIDATION_ERROR", "Hobby name is required.")

    visibility = data.get("visibility") or "private"
    if visibility not in {"private", "public"}:
        visibility = "private"

    raw_tags = data.get("tags") or []
    if isinstance(raw_tags, str):
        tags = [t.strip().lstrip("#") for t in raw_tags.split(",") if t.strip()]
    else:
        tags = [str(t).strip().lstrip("#") for t in raw_tags if str(t).strip()]

    space = HobbySpace(
        user_id=user.id,
        name=name[:120],
        slug=slugify(name),
        description=(data.get("description") or "").strip(),
        cover_url=data.get("cover_url") or None,
        icon=(data.get("icon") or "sparkles").strip()[:64],
        started_at=_parse_date(data.get("started_at")),
        visibility=visibility,
        tags=tags[:12],
    )
    db.session.add(space)
    db.session.commit()
    return created(space.to_dict(current_user_id=user.id))


@spaces_bp.get("/spaces/<int:space_id>")
def get_space(space_id: int):
    current = get_optional_current_user()
    space = HobbySpace.query.get(space_id)
    if not space:
        return error("NOT_FOUND", "Hobby space not found.", 404)
    if not _can_view_space(space, current):
        return error("FORBIDDEN", "This hobby space is private.", 403)
    return ok(space.to_dict(current_user_id=current.id if current else None))


@spaces_bp.put("/spaces/<int:space_id>")
@active_user_required
def update_space(user: User, space_id: int):
    space = HobbySpace.query.get(space_id)
    if not space:
        return error("NOT_FOUND", "Hobby space not found.", 404)
    if space.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this hobby space.", 403)

    data = request.get_json(silent=True) or {}
    if "name" in data and (data["name"] or "").strip():
        space.name = data["name"].strip()[:120]
        space.slug = slugify(space.name)
    if "description" in data:
        space.description = (data["description"] or "").strip()
    if "cover_url" in data:
        space.cover_url = data["cover_url"] or None
    if "icon" in data and data["icon"]:
        space.icon = str(data["icon"]).strip()[:64]
    if "started_at" in data:
        space.started_at = _parse_date(data["started_at"])
    if "visibility" in data and data["visibility"] in {"private", "public"}:
        space.visibility = data["visibility"]
    if "tags" in data:
        raw_tags = data["tags"] or []
        if isinstance(raw_tags, str):
            space.tags = [t.strip().lstrip("#") for t in raw_tags.split(",") if t.strip()][:12]
        else:
            space.tags = [str(t).strip().lstrip("#") for t in raw_tags if str(t).strip()][:12]

    db.session.commit()
    return ok(space.to_dict(current_user_id=user.id))


@spaces_bp.delete("/spaces/<int:space_id>")
@active_user_required
def delete_space(user: User, space_id: int):
    space = HobbySpace.query.get(space_id)
    if not space:
        return error("NOT_FOUND", "Hobby space not found.", 404)
    if space.user_id != user.id:
        return error("FORBIDDEN", "You cannot delete this hobby space.", 403)
    assets_to_delete = [
        (m.provider, m.public_id, m.media_type)
        for rec in space.records
        for m in rec.media
        if m.public_id
    ]
    db.session.delete(space)
    db.session.commit()
    for provider, public_id, media_type in assets_to_delete:
        delete_media_asset(provider, public_id, media_type)
    return ok({"deleted": True})


# -------------------- PROJECTS --------------------


@spaces_bp.get("/projects")
def list_projects():
    current = get_optional_current_user()
    space_id = request.args.get("space_id", type=int)
    scope = (request.args.get("scope") or "mine").strip()

    query = Project.query
    if space_id:
        space = HobbySpace.query.get(space_id)
        if not space:
            return error("NOT_FOUND", "Hobby space not found.", 404)
        if not _can_view_space(space, current):
            return error("FORBIDDEN", "This hobby space is private.", 403)
        query = query.filter_by(hobby_space_id=space_id)
        if not current or current.id != space.user_id:
            query = query.filter_by(visibility="public")
    elif scope == "public":
        query = query.join(HobbySpace).filter(
            Project.visibility == "public", HobbySpace.visibility == "public"
        )
    elif current:
        query = query.filter_by(user_id=current.id)
    else:
        query = query.join(HobbySpace).filter(
            Project.visibility == "public", HobbySpace.visibility == "public"
        )

    projects = query.order_by(Project.updated_at.desc()).all()
    return ok(
        [p.to_dict(current_user_id=current.id if current else None) for p in projects]
    )


@spaces_bp.post("/projects")
@active_user_required
def create_project(user: User):
    data = request.get_json(silent=True) or {}
    space_id = data.get("hobby_space_id")
    title = (data.get("title") or "").strip()
    if not space_id or not title:
        return error("VALIDATION_ERROR", "Hobby space and project title are required.")

    space = HobbySpace.query.get(int(space_id))
    if not space or space.user_id != user.id:
        return error("FORBIDDEN", "Invalid hobby space.", 403)

    visibility = data.get("visibility") or space.visibility
    if visibility not in {"private", "public"}:
        visibility = "private"

    project = Project(
        hobby_space_id=space.id,
        user_id=user.id,
        title=title[:180],
        description=(data.get("description") or "").strip(),
        cover_url=data.get("cover_url") or None,
        status=data.get("status") if data.get("status") in {"active", "completed", "paused"} else "active",
        visibility=visibility,
    )
    db.session.add(project)
    db.session.commit()
    return created(project.to_dict(current_user_id=user.id))


@spaces_bp.get("/projects/<int:project_id>")
def get_project(project_id: int):
    current = get_optional_current_user()
    project = Project.query.get(project_id)
    if not project:
        return error("NOT_FOUND", "Project not found.", 404)
    if not _can_view_project(project, current):
        return error("FORBIDDEN", "This project is private.", 403)

    data = project.to_dict(current_user_id=current.id if current else None)
    data["records"] = [
        _serialize_record(r, current)
        for r in project.records
        if _can_view_record(r, current)
    ]
    return ok(data)


@spaces_bp.put("/projects/<int:project_id>")
@active_user_required
def update_project(user: User, project_id: int):
    project = Project.query.get(project_id)
    if not project:
        return error("NOT_FOUND", "Project not found.", 404)
    if project.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this project.", 403)

    data = request.get_json(silent=True) or {}
    if "title" in data and (data["title"] or "").strip():
        project.title = data["title"].strip()[:180]
    if "description" in data:
        project.description = (data["description"] or "").strip()
    if "status" in data and data["status"] in {"active", "completed", "paused"}:
        project.status = data["status"]
    if "visibility" in data and data["visibility"] in {"private", "public"}:
        project.visibility = data["visibility"]
    if "cover_url" in data:
        project.cover_url = data["cover_url"] or None

    db.session.commit()
    return ok(project.to_dict(current_user_id=user.id))


@spaces_bp.delete("/projects/<int:project_id>")
@active_user_required
def delete_project(user: User, project_id: int):
    project = Project.query.get(project_id)
    if not project:
        return error("NOT_FOUND", "Project not found.", 404)
    if project.user_id != user.id:
        return error("FORBIDDEN", "You cannot delete this project.", 403)
    db.session.delete(project)
    db.session.commit()
    return ok({"deleted": True})


# -------------------- RECORDS --------------------


@spaces_bp.get("/records")
def list_records():
    current = get_optional_current_user()
    space_id = request.args.get("space_id", type=int)
    project_id = request.args.get("project_id", type=int)
    scope = (request.args.get("scope") or "mine").strip()
    tag = (request.args.get("tag") or "").strip().lower()
    q = (request.args.get("q") or "").strip()
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 15, type=int)

    query = HobbyRecord.query.filter(HobbyRecord.is_removed.is_(False))

    if current:
        blocked_rows = BlockedUser.query.filter(
            or_(BlockedUser.blocker_id == current.id, BlockedUser.blocked_id == current.id)
        ).all()
        blocked_ids = {
            r.blocked_id if r.blocker_id == current.id else r.blocker_id
            for r in blocked_rows
        }
        if blocked_ids:
            query = query.filter(~HobbyRecord.user_id.in_(blocked_ids))

    if space_id:
        space = HobbySpace.query.get(space_id)
        if not space:
            return error("NOT_FOUND", "Hobby space not found.", 404)
        if not _can_view_space(space, current):
            return error("FORBIDDEN", "This hobby space is private.", 403)
        query = query.filter(HobbyRecord.hobby_space_id == space_id)
        if not current or current.id != space.user_id:
            query = query.filter(HobbyRecord.visibility == "public")
    elif project_id:
        project = Project.query.get(project_id)
        if not project or not _can_view_project(project, current):
            return error("FORBIDDEN", "This project is private or unavailable.", 403)
        query = query.filter(HobbyRecord.project_id == project_id)
        if not current or current.id != project.user_id:
            query = query.filter(HobbyRecord.visibility == "public")
    elif scope == "mine" and current:
        query = query.filter(HobbyRecord.user_id == current.id)
    elif scope == "following" and current:
        following_ids = [
            f.following_id for f in Follow.query.filter_by(follower_id=current.id).all()
        ]
        query = query.join(HobbySpace).filter(
            HobbyRecord.user_id.in_(following_ids),
            HobbyRecord.visibility == "public",
            HobbySpace.visibility == "public",
        )
    else:
        query = query.join(HobbySpace).filter(
            HobbyRecord.visibility == "public", HobbySpace.visibility == "public"
        )

    if q:
        like_q = f"%{q}%"
        query = query.filter(
            or_(HobbyRecord.title.ilike(like_q), HobbyRecord.notes.ilike(like_q))
        )

    if tag:
        query = query.join(RecordTag).join(CustomTag).filter(CustomTag.slug == slugify(tag))

    items, meta = paginate_query(
        query.order_by(HobbyRecord.activity_date.desc(), HobbyRecord.created_at.desc()),
        page,
        per_page,
    )
    visible = [r for r in items if _can_view_record(r, current)]
    return ok([_serialize_record(r, current) for r in visible], meta=meta)


@spaces_bp.post("/records")
@active_user_required
def create_record(user: User):
    data = request.get_json(silent=True) or {}
    space_id = data.get("hobby_space_id")
    if not space_id:
        return error("VALIDATION_ERROR", "Please choose a Hobby Space for this record.")

    space = HobbySpace.query.get(int(space_id))
    if not space or space.user_id != user.id:
        return error("FORBIDDEN", "Invalid hobby space.", 403)

    title = (data.get("title") or "").strip()
    notes = (data.get("notes") or "").strip()
    media_items = data.get("media") or []
    if not title and not notes and not media_items:
        return error(
            "VALIDATION_ERROR",
            "Add a title, some notes, or a photo/video to save this record.",
        )

    project_id = data.get("project_id")
    if project_id:
        proj = Project.query.get(int(project_id))
        if not proj or proj.user_id != user.id or proj.hobby_space_id != space.id:
            return error("VALIDATION_ERROR", "Invalid project for this hobby space.")

    visibility = data.get("visibility") or space.visibility
    if visibility not in {"private", "public"}:
        visibility = "private"

    record = HobbyRecord(
        hobby_space_id=space.id,
        project_id=int(project_id) if project_id else None,
        user_id=user.id,
        title=title[:200],
        notes=notes,
        record_type=(data.get("record_type") or "").strip()[:40] or None,
        external_link=(data.get("external_link") or "").strip()[:512] or None,
        activity_date=_parse_date(data.get("activity_date")),
        visibility=visibility,
    )
    db.session.add(record)
    db.session.flush()

    for idx, m in enumerate(media_items[:8]):
        if m.get("url"):
            db.session.add(
                RecordMedia(
                    record_id=record.id,
                    provider=m.get("provider", "local"),
                    public_id=m.get("public_id"),
                    media_type=m.get("media_type", "image"),
                    url=m["url"],
                    mime_type=m.get("mime_type", "image/jpeg"),
                    format=m.get("format"),
                    file_size=int(m.get("file_size") or 0),
                    width=m.get("width"),
                    height=m.get("height"),
                    duration=m.get("duration"),
                    sort_order=idx,
                )
            )

    _sync_record_tags(record, user.id, data.get("tags"))
    db.session.commit()
    return created(_serialize_record(record, user))


@spaces_bp.get("/records/<int:record_id>")
def get_record(record_id: int):
    current = get_optional_current_user()
    record = HobbyRecord.query.get(record_id)
    if not record or record.is_removed:
        return error("NOT_FOUND", "Record not found.", 404)
    if not _can_view_record(record, current):
        return error("FORBIDDEN", "This record is private.", 403)
    return ok(_serialize_record(record, current))


@spaces_bp.put("/records/<int:record_id>")
@active_user_required
def update_record(user: User, record_id: int):
    record = HobbyRecord.query.get(record_id)
    if not record or record.is_removed:
        return error("NOT_FOUND", "Record not found.", 404)
    if record.user_id != user.id:
        return error("FORBIDDEN", "You cannot edit this record.", 403)

    data = request.get_json(silent=True) or {}
    if "title" in data:
        record.title = (data["title"] or "").strip()[:200]
    if "notes" in data:
        record.notes = (data["notes"] or "").strip()
    if "record_type" in data:
        record.record_type = (data["record_type"] or "").strip()[:40] or None
    if "external_link" in data:
        record.external_link = (data["external_link"] or "").strip()[:512] or None
    if "activity_date" in data:
        record.activity_date = _parse_date(data["activity_date"])
    if "visibility" in data and data["visibility"] in {"private", "public"}:
        record.visibility = data["visibility"]
    if "project_id" in data:
        pid = data["project_id"]
        if pid:
            proj = Project.query.get(int(pid))
            if proj and proj.user_id == user.id:
                record.project_id = proj.id
        else:
            record.project_id = None
    if "tags" in data:
        _sync_record_tags(record, user.id, data["tags"])

    db.session.commit()
    return ok(_serialize_record(record, user))


@spaces_bp.delete("/records/<int:record_id>")
@active_user_required
def delete_record(user: User, record_id: int):
    record = HobbyRecord.query.get(record_id)
    if not record or record.is_removed:
        return error("NOT_FOUND", "Record not found.", 404)
    if record.user_id != user.id and user.role != "admin":
        return error("FORBIDDEN", "You cannot delete this record.", 403)
    assets_to_delete = [
        (m.provider, m.public_id, m.media_type)
        for m in record.media
        if m.public_id
    ]
    record.is_removed = True
    db.session.commit()
    for provider, public_id, media_type in assets_to_delete:
        delete_media_asset(provider, public_id, media_type)
    return ok({"deleted": True})


@spaces_bp.post("/records/<int:record_id>/like")
@active_user_required
def like_record(user: User, record_id: int):
    record = HobbyRecord.query.get(record_id)
    if not record or not _can_view_record(record, user):
        return error("NOT_FOUND", "Record not found.", 404)
    if not RecordLike.query.filter_by(record_id=record.id, user_id=user.id).first():
        db.session.add(RecordLike(record_id=record.id, user_id=user.id))
        create_notification(
            recipient_id=record.user_id,
            actor_id=user.id,
            notification_type="like",
            summary=f"{user.profile.full_name if user.profile else user.username} liked your hobby record.",
            entity_type="record",
            entity_id=record.id,
        )
        db.session.commit()
    return ok({"liked_by_me": True, "like_count": len(record.likes)})


@spaces_bp.delete("/records/<int:record_id>/like")
@active_user_required
def unlike_record(user: User, record_id: int):
    record = HobbyRecord.query.get(record_id)
    if not record:
        return error("NOT_FOUND", "Record not found.", 404)
    RecordLike.query.filter_by(record_id=record.id, user_id=user.id).delete()
    db.session.commit()
    return ok({"liked_by_me": False, "like_count": len(record.likes)})


@spaces_bp.get("/records/<int:record_id>/comments")
def list_record_comments(record_id: int):
    current = get_optional_current_user()
    record = HobbyRecord.query.get(record_id)
    if not record or not _can_view_record(record, current):
        return error("NOT_FOUND", "Record not found.", 404)
    top_level = (
        RecordComment.query.filter_by(record_id=record.id, parent_id=None, is_removed=False)
        .order_by(RecordComment.created_at.asc())
        .all()
    )
    return ok([_serialize_comment(c) for c in top_level])


@spaces_bp.post("/records/<int:record_id>/comments")
@active_user_required
def create_record_comment(user: User, record_id: int):
    record = HobbyRecord.query.get(record_id)
    if not record or not _can_view_record(record, user):
        return error("NOT_FOUND", "Record not found.", 404)
    data = request.get_json(silent=True) or {}
    body = (data.get("body") or "").strip()
    if not body:
        return error("VALIDATION_ERROR", "Comment cannot be empty.")
    parent_id = data.get("parent_id")
    if parent_id:
        parent = RecordComment.query.filter_by(id=parent_id, record_id=record.id).first()
        if not parent:
            return error("NOT_FOUND", "Parent comment not found.", 404)

    comment = RecordComment(
        record_id=record.id, author_id=user.id, parent_id=parent_id, body=body
    )
    db.session.add(comment)
    create_notification(
        recipient_id=record.user_id,
        actor_id=user.id,
        notification_type="comment",
        summary=f"{user.profile.full_name if user.profile else user.username} commented on your hobby record.",
        entity_type="record",
        entity_id=record.id,
    )
    db.session.commit()
    return created(_serialize_comment(comment))


@spaces_bp.post("/saved/records/<int:record_id>")
@active_user_required
def save_record(user: User, record_id: int):
    record = HobbyRecord.query.get(record_id)
    if not record or not _can_view_record(record, user):
        return error("NOT_FOUND", "Record not found.", 404)
    if not SavedRecord.query.filter_by(user_id=user.id, record_id=record_id).first():
        db.session.add(SavedRecord(user_id=user.id, record_id=record_id))
        db.session.commit()
    return ok({"saved": True})


@spaces_bp.delete("/saved/records/<int:record_id>")
@active_user_required
def unsave_record(user: User, record_id: int):
    SavedRecord.query.filter_by(user_id=user.id, record_id=record_id).delete()
    db.session.commit()
    return ok({"saved": False})
