from datetime import date, datetime, timezone
from flask import Blueprint, request
from sqlalchemy import or_
from app.extensions import db
from app.middleware.auth import (
    active_user_required,
    get_optional_current_user,
    is_community_moderator,
)
from app.models.community_features import (
    Challenge,
    ChallengeParticipant,
    ChallengeSubmission,
    Resource,
)
from app.models.hobby import Community, Hobby
from app.models.hobby_space import HobbyRecord, SavedRecord
from app.models.post import Post
from app.models.social import SavedChallenge, SavedPost, SavedResource
from app.models.user import User, UserProfile
from app.routes.posts import _serialize_post
from app.routes.spaces import _can_view_record, _serialize_record
from app.utils.responses import created, error, ok
from app.utils.validators import is_valid_url, slugify

cr_bp = Blueprint("challenges_resources", __name__, url_prefix="/api/v1")


def _serialize_challenge(c: Challenge, current: User | None) -> dict:
    today = date.today()
    if c.end_date < today:
        phase = "completed"
    elif c.start_date > today:
        phase = "upcoming"
    else:
        phase = "active"

    joined = False
    saved = False
    if current:
        joined = any(p.user_id == current.id for p in c.participants)
        saved = (
            SavedChallenge.query.filter_by(challenge_id=c.id, user_id=current.id).first()
            is not None
        )

    return {
        "id": c.id,
        "slug": c.slug,
        "title": c.title,
        "description": c.description,
        "cover_url": c.cover_url,
        "hobby_id": c.hobby_id,
        "hobby_name": c.hobby.name if c.hobby else None,
        "hobby_slug": c.hobby.slug if c.hobby else None,
        "community_id": c.community_id,
        "community_name": c.community.name if c.community else None,
        "how_it_works": c.how_it_works or [],
        "start_date": c.start_date.isoformat(),
        "end_date": c.end_date.isoformat(),
        "phase": phase,
        "is_featured": c.is_featured,
        "participant_count": len(c.participants),
        "is_joined": joined,
        "saved_by_me": saved,
    }


def _serialize_resource(r: Resource, current: User | None) -> dict:
    saved = False
    if current:
        saved = (
            SavedResource.query.filter_by(resource_id=r.id, user_id=current.id).first()
            is not None
        )
    return {
        "id": r.id,
        "title": r.title,
        "description": r.description,
        "resource_type": r.resource_type,
        "external_url": r.external_url,
        "hobby_id": r.hobby_id,
        "hobby_name": r.hobby.name if r.hobby else None,
        "hobby_slug": r.hobby.slug if r.hobby else None,
        "community_id": r.community_id,
        "community_name": r.community.name if r.community else None,
        "author": r.author.to_summary() if r.author else None,
        "saved_by_me": saved,
        "created_at": r.created_at.isoformat(),
    }


@cr_bp.get("/challenges")
def list_challenges():
    current = get_optional_current_user()
    tab = (request.args.get("tab") or "featured").strip()
    community_slug = (request.args.get("community") or "").strip()

    query = Challenge.query
    if community_slug:
        comm = Community.query.filter_by(slug=community_slug).first()
        if comm:
            query = query.filter_by(community_id=comm.id)

    items = query.order_by(Challenge.is_featured.desc(), Challenge.start_date.desc()).all()
    serialized = [_serialize_challenge(c, current) for c in items]

    if tab == "featured":
        filtered = [c for c in serialized if c["is_featured"]] or serialized
    elif tab == "active":
        filtered = [c for c in serialized if c["phase"] == "active"]
    elif tab == "upcoming":
        filtered = [c for c in serialized if c["phase"] == "upcoming"]
    elif tab == "completed":
        filtered = [c for c in serialized if c["phase"] == "completed"]
    elif tab == "my":
        filtered = [c for c in serialized if c["is_joined"]]
    else:
        filtered = serialized

    return ok(filtered)


@cr_bp.get("/challenges/<string:slug>")
def get_challenge(slug: str):
    current = get_optional_current_user()
    c = Challenge.query.filter_by(slug=slug).first()
    if not c:
        return error("NOT_FOUND", "Challenge not found.", 404)
    data = _serialize_challenge(c, current)
    data["participants"] = [
        {**p.user.to_summary(), "status": p.status}
        for p in c.participants[:24]
        if p.user
    ]
    data["submissions"] = [
        {
            "id": s.id,
            "user": s.user.to_summary() if s.user else None,
            "notes": s.notes,
            "media_url": s.media_url,
            "created_at": s.created_at.isoformat(),
        }
        for s in c.submissions
    ]
    return ok(data)


@cr_bp.post("/challenges")
@active_user_required
def create_challenge(user: User):
    data = request.get_json(silent=True) or {}
    community_id = data.get("community_id")
    if not is_community_moderator(user, community_id):
        return error("FORBIDDEN", "Only moderators or admins can create challenges.", 403)

    title = (data.get("title") or "").strip()
    if not title or not data.get("hobby_id"):
        return error("VALIDATION_ERROR", "Title and hobby are required.")

    base_slug = slugify(title)
    slug = base_slug
    idx = 2
    while Challenge.query.filter_by(slug=slug).first():
        slug = f"{base_slug}-{idx}"
        idx += 1

    try:
        start_d = date.fromisoformat(data.get("start_date") or date.today().isoformat())
        end_d = date.fromisoformat(data.get("end_date") or date.today().isoformat())
    except ValueError:
        return error("VALIDATION_ERROR", "Invalid date format.")

    challenge = Challenge(
        hobby_id=data["hobby_id"],
        community_id=community_id,
        created_by=user.id,
        title=title,
        slug=slug,
        description=(data.get("description") or "").strip(),
        cover_url=data.get("cover_url"),
        how_it_works=data.get("how_it_works") or [],
        start_date=start_d,
        end_date=end_d,
        is_featured=bool(data.get("is_featured", False)),
    )
    db.session.add(challenge)
    db.session.commit()
    return created(_serialize_challenge(challenge, user))


@cr_bp.post("/challenges/<string:slug>/join")
@active_user_required
def join_challenge(user: User, slug: str):
    c = Challenge.query.filter_by(slug=slug).first()
    if not c:
        return error("NOT_FOUND", "Challenge not found.", 404)
    if not ChallengeParticipant.query.filter_by(
        challenge_id=c.id, user_id=user.id
    ).first():
        db.session.add(ChallengeParticipant(challenge_id=c.id, user_id=user.id))
        db.session.commit()
    return ok(_serialize_challenge(c, user))


@cr_bp.delete("/challenges/<string:slug>/join")
@active_user_required
def leave_challenge(user: User, slug: str):
    c = Challenge.query.filter_by(slug=slug).first()
    if not c:
        return error("NOT_FOUND", "Challenge not found.", 404)
    ChallengeParticipant.query.filter_by(challenge_id=c.id, user_id=user.id).delete()
    db.session.commit()
    return ok(_serialize_challenge(c, user))


@cr_bp.post("/challenges/<string:slug>/submissions")
@active_user_required
def submit_challenge_progress(user: User, slug: str):
    c = Challenge.query.filter_by(slug=slug).first()
    if not c:
        return error("NOT_FOUND", "Challenge not found.", 404)
    part = ChallengeParticipant.query.filter_by(
        challenge_id=c.id, user_id=user.id
    ).first()
    if not part:
        part = ChallengeParticipant(challenge_id=c.id, user_id=user.id)
        db.session.add(part)

    data = request.get_json(silent=True) or {}
    notes = (data.get("notes") or "").strip()
    if not notes:
        return error("VALIDATION_ERROR", "Progress notes are required.")

    if data.get("mark_completed"):
        part.status = "completed"
        part.completed_at = datetime.now(timezone.utc)

    sub = ChallengeSubmission(
        challenge_id=c.id,
        user_id=user.id,
        notes=notes,
        media_url=data.get("media_url"),
    )
    db.session.add(sub)
    db.session.commit()
    return created(
        {
            "id": sub.id,
            "notes": sub.notes,
            "media_url": sub.media_url,
            "created_at": sub.created_at.isoformat(),
        }
    )


@cr_bp.get("/resources")
def list_resources():
    current = get_optional_current_user()
    rtype = (request.args.get("type") or "").strip()
    hobby_slug = (request.args.get("hobby") or "").strip()
    community_slug = (request.args.get("community") or "").strip()
    q = (request.args.get("q") or "").strip()

    query = Resource.query
    if rtype and rtype != "all":
        query = query.filter_by(resource_type=rtype)
    if hobby_slug:
        h = Hobby.query.filter_by(slug=hobby_slug).first()
        if h:
            query = query.filter_by(hobby_id=h.id)
    if community_slug:
        c = Community.query.filter_by(slug=community_slug).first()
        if c:
            query = query.filter_by(community_id=c.id)
    if q:
        like_q = f"%{q}%"
        query = query.filter(
            or_(Resource.title.ilike(like_q), Resource.description.ilike(like_q))
        )

    items = query.order_by(Resource.created_at.desc()).all()
    return ok([_serialize_resource(r, current) for r in items])


@cr_bp.post("/resources")
@active_user_required
def create_resource(user: User):
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    url = (data.get("external_url") or "").strip()
    hobby_id = data.get("hobby_id")
    rtype = (data.get("resource_type") or "article").strip()

    if not title or not hobby_id:
        return error("VALIDATION_ERROR", "Title and hobby are required.")
    if not is_valid_url(url):
        return error("VALIDATION_ERROR", "Please provide a valid http(s) URL.")
    if rtype not in {"article", "tutorial", "book", "video", "guide"}:
        rtype = "article"

    res = Resource(
        author_id=user.id,
        hobby_id=hobby_id,
        community_id=data.get("community_id"),
        title=title,
        description=(data.get("description") or "").strip(),
        resource_type=rtype,
        external_url=url,
    )
    db.session.add(res)
    db.session.commit()
    return created(_serialize_resource(res, user))


@cr_bp.delete("/resources/<int:resource_id>")
@active_user_required
def delete_resource(user: User, resource_id: int):
    res = Resource.query.get(resource_id)
    if not res:
        return error("NOT_FOUND", "Resource not found.", 404)
    if res.author_id != user.id and user.role != "admin":
        return error("FORBIDDEN", "You cannot delete this resource.", 403)
    db.session.delete(res)
    db.session.commit()
    return ok({"deleted": True})


@cr_bp.get("/saved")
@active_user_required
def get_saved_content(user: User):
    tab = (request.args.get("tab") or "records").strip()
    if tab == "records":
        rows = SavedRecord.query.filter_by(user_id=user.id).all()
        items = [HobbyRecord.query.get(r.record_id) for r in rows]
        return ok([_serialize_record(r, user) for r in items if r and _can_view_record(r, user)])
    if tab == "resources":
        rows = SavedResource.query.filter_by(user_id=user.id).all()
        items = [Resource.query.get(r.resource_id) for r in rows]
        return ok([_serialize_resource(r, user) for r in items if r])
    if tab == "challenges":
        rows = SavedChallenge.query.filter_by(user_id=user.id).all()
        items = [Challenge.query.get(r.challenge_id) for r in rows]
        return ok([_serialize_challenge(c, user) for c in items if c])

    rows = SavedPost.query.filter_by(user_id=user.id).all()
    items = [Post.query.get(r.post_id) for r in rows]
    return ok([_serialize_post(p, user) for p in items if p and not p.is_removed])


@cr_bp.post("/saved/posts/<int:post_id>")
@active_user_required
def save_post(user: User, post_id: int):
    if not Post.query.get(post_id):
        return error("NOT_FOUND", "Post not found.", 404)
    if not SavedPost.query.filter_by(user_id=user.id, post_id=post_id).first():
        db.session.add(SavedPost(user_id=user.id, post_id=post_id))
        db.session.commit()
    return ok({"saved": True})


@cr_bp.delete("/saved/posts/<int:post_id>")
@active_user_required
def unsave_post(user: User, post_id: int):
    SavedPost.query.filter_by(user_id=user.id, post_id=post_id).delete()
    db.session.commit()
    return ok({"saved": False})


@cr_bp.post("/saved/resources/<int:resource_id>")
@active_user_required
def save_resource(user: User, resource_id: int):
    if not Resource.query.get(resource_id):
        return error("NOT_FOUND", "Resource not found.", 404)
    if not SavedResource.query.filter_by(user_id=user.id, resource_id=resource_id).first():
        db.session.add(SavedResource(user_id=user.id, resource_id=resource_id))
        db.session.commit()
    return ok({"saved": True})


@cr_bp.delete("/saved/resources/<int:resource_id>")
@active_user_required
def unsave_resource(user: User, resource_id: int):
    SavedResource.query.filter_by(user_id=user.id, resource_id=resource_id).delete()
    db.session.commit()
    return ok({"saved": False})


@cr_bp.post("/saved/challenges/<int:challenge_id>")
@active_user_required
def save_challenge(user: User, challenge_id: int):
    if not Challenge.query.get(challenge_id):
        return error("NOT_FOUND", "Challenge not found.", 404)
    if not SavedChallenge.query.filter_by(user_id=user.id, challenge_id=challenge_id).first():
        db.session.add(SavedChallenge(user_id=user.id, challenge_id=challenge_id))
        db.session.commit()
    return ok({"saved": True})


@cr_bp.delete("/saved/challenges/<int:challenge_id>")
@active_user_required
def unsave_challenge(user: User, challenge_id: int):
    SavedChallenge.query.filter_by(user_id=user.id, challenge_id=challenge_id).delete()
    db.session.commit()
    return ok({"saved": False})


@cr_bp.get("/search")
def global_search():
    current = get_optional_current_user()
    q = (request.args.get("q") or "").strip()
    if not q:
        return ok(
            {
                "hobbies": [],
                "communities": [],
                "people": [],
                "posts": [],
                "challenges": [],
                "resources": [],
            }
        )
    like_q = f"%{q}%"
    hobbies = Hobby.query.filter(Hobby.name.ilike(like_q)).limit(8).all()
    communities = Community.query.filter(
        or_(Community.name.ilike(like_q), Community.description.ilike(like_q))
    ).limit(8).all()
    people = (
        User.query.join(UserProfile)
        .filter(
            User.is_active.is_(True),
            User.is_suspended.is_(False),
            or_(User.username.ilike(like_q), UserProfile.full_name.ilike(like_q)),
        )
        .limit(8)
        .all()
    )
    posts = (
        Post.query.filter(
            Post.is_removed.is_(False),
            Post.visibility == "public",
            or_(Post.body.ilike(like_q), Post.title.ilike(like_q)),
        )
        .order_by(Post.created_at.desc())
        .limit(8)
        .all()
    )
    challenges = Challenge.query.filter(Challenge.title.ilike(like_q)).limit(8).all()
    resources = Resource.query.filter(Resource.title.ilike(like_q)).limit(8).all()

    return ok(
        {
            "hobbies": [h.to_dict() for h in hobbies],
            "communities": [
                c.to_dict(current_user_id=current.id if current else None)
                for c in communities
            ],
            "people": [u.to_summary() for u in people],
            "posts": [_serialize_post(p, current) for p in posts],
            "challenges": [_serialize_challenge(c, current) for c in challenges],
            "resources": [_serialize_resource(r, current) for r in resources],
        }
    )
