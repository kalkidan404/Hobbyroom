from flask import Blueprint, request
from sqlalchemy import or_
from app.extensions import db
from app.middleware.auth import active_user_required, get_optional_current_user
from app.models.hobby import CommunityMember, Hobby, UserHobby
from app.models.hobby_space import HobbyRecord, HobbySpace
from app.models.learning import LearningJourney
from app.models.post import Post
from app.models.user import BlockedUser, Follow, User, UserProfile
from app.services.notifications import create_notification
from app.utils.responses import error, ok, paginate_query

users_bp = Blueprint("users", __name__, url_prefix="/api/v1/users")


def _blocked_ids_for(user: User | None) -> set[int]:
    if not user:
        return set()
    rows = BlockedUser.query.filter(
        or_(BlockedUser.blocker_id == user.id, BlockedUser.blocked_id == user.id)
    ).all()
    ids = set()
    for r in rows:
        ids.add(r.blocked_id if r.blocker_id == user.id else r.blocker_id)
    return ids


@users_bp.get("")
def list_users():
    current = get_optional_current_user()
    q = (request.args.get("q") or "").strip().lower()
    hobby_slug = (request.args.get("hobby") or "").strip()
    tab = (request.args.get("tab") or "suggested").strip()
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 12, type=int)

    blocked = _blocked_ids_for(current)
    query = User.query.join(UserProfile).filter(
        User.is_active.is_(True), User.is_suspended.is_(False)
    )
    if current:
        query = query.filter(User.id != current.id)
    if blocked:
        query = query.filter(~User.id.in_(blocked))

    if q:
        like_q = f"%{q}%"
        query = query.filter(
            or_(
                User.username.ilike(like_q),
                UserProfile.full_name.ilike(like_q),
                UserProfile.bio.ilike(like_q),
            )
        )

    if hobby_slug:
        hobby = Hobby.query.filter_by(slug=hobby_slug).first()
        if hobby:
            query = query.join(UserHobby).filter(UserHobby.hobby_id == hobby.id)

    users, meta = paginate_query(query.order_by(User.created_at.desc()), page, per_page)

    current_hobby_ids = (
        {uh.hobby_id for uh in current.user_hobbies} if current else set()
    )
    following_ids = (
        {f.following_id for f in Follow.query.filter_by(follower_id=current.id).all()}
        if current
        else set()
    )

    results = []
    for u in users:
        u_hobbies = [uh.hobby for uh in u.user_hobbies if uh.hobby]
        shared_count = sum(1 for h in u_hobbies if h.id in current_hobby_ids)
        item = u.to_summary()
        item["hobbies"] = [{"id": h.id, "name": h.name, "slug": h.slug} for h in u_hobbies]
        item["shared_hobbies_count"] = shared_count
        item["is_following"] = u.id in following_ids
        item["follower_count"] = Follow.query.filter_by(following_id=u.id).count()
        results.append(item)

    if tab == "suggested" and current_hobby_ids:
        results.sort(key=lambda x: x["shared_hobbies_count"], reverse=True)

    return ok(results, meta=meta)


@users_bp.get("/<string:username>")
def get_profile(username: str):
    current = get_optional_current_user()
    target = User.query.filter_by(username=username.lower(), is_active=True).first()
    if not target or target.is_suspended:
        return error("NOT_FOUND", "User not found.", 404)

    if current and target.id in _blocked_ids_for(current):
        return error("FORBIDDEN", "Profile is unavailable.", 403)

    profile = target.profile
    visibility = profile.profile_visibility if profile else "public"
    is_own = current is not None and current.id == target.id
    is_following = (
        Follow.query.filter_by(follower_id=current.id, following_id=target.id).first()
        is not None
        if current
        else False
    )

    if visibility == "private" and not is_own:
        return error("FORBIDDEN", "This profile is private.", 403)
    if visibility == "followers" and not (is_own or is_following):
        return error("FORBIDDEN", "Only followers can view this profile.", 403)

    follower_count = Follow.query.filter_by(following_id=target.id).count()
    following_count = Follow.query.filter_by(follower_id=target.id).count()
    post_count = Post.query.filter_by(author_id=target.id, is_removed=False).count()
    journey_query = LearningJourney.query.filter_by(user_id=target.id)
    if not is_own:
        journey_query = journey_query.filter_by(visibility="public")
    journeys = [j.to_dict() for j in journey_query.order_by(LearningJourney.updated_at.desc()).all()]

    communities = [
        m.community.to_dict(current_user_id=current.id if current else None)
        for m in CommunityMember.query.filter_by(user_id=target.id).all()
        if m.community
    ]

    spaces_query = HobbySpace.query.filter_by(user_id=target.id)
    if not is_own:
        spaces_query = spaces_query.filter_by(visibility="public")
    spaces = [
        s.to_dict(current_user_id=current.id if current else None)
        for s in spaces_query.order_by(HobbySpace.updated_at.desc()).all()
    ]

    data = target.to_summary()
    data.update(
        {
            "is_own": is_own,
            "is_following": is_following,
            "follower_count": follower_count,
            "following_count": following_count,
            "post_count": post_count,
            "hobbies": [uh.hobby.to_dict() for uh in target.user_hobbies if uh.hobby],
            "communities": communities,
            "spaces": spaces,
            "journeys": journeys,
        }
    )
    return ok(data)


@users_bp.put("/me/profile")
@active_user_required
def update_my_profile(user: User):
    data = request.get_json(silent=True) or {}
    profile = user.profile
    if not profile:
        profile = UserProfile(user_id=user.id, full_name=user.username)
        db.session.add(profile)

    if "full_name" in data and len((data["full_name"] or "").strip()) >= 2:
        profile.full_name = data["full_name"].strip()
    if "bio" in data:
        profile.bio = (data["bio"] or "").strip()
    if "location" in data:
        profile.location = (data["location"] or "").strip()
    if "avatar_url" in data:
        profile.avatar_url = data["avatar_url"] or None
    if "cover_url" in data:
        profile.cover_url = data["cover_url"] or None

    db.session.commit()
    return ok(user.to_summary())


@users_bp.put("/me/hobbies")
@active_user_required
def update_my_hobbies(user: User):
    data = request.get_json(silent=True) or {}
    hobby_ids = data.get("hobby_ids") or []
    UserHobby.query.filter_by(user_id=user.id).delete()
    for hid in hobby_ids:
        if Hobby.query.get(hid):
            db.session.add(UserHobby(user_id=user.id, hobby_id=hid))
    db.session.commit()
    return ok([uh.hobby.to_dict() for uh in user.user_hobbies if uh.hobby])


@users_bp.post("/<string:username>/follow")
@active_user_required
def follow_user(user: User, username: str):
    target = User.query.filter_by(username=username.lower(), is_active=True).first()
    if not target or target.is_suspended:
        return error("NOT_FOUND", "User not found.", 404)
    if target.id == user.id:
        return error("VALIDATION_ERROR", "You cannot follow yourself.")
    if target.id in _blocked_ids_for(user):
        return error("FORBIDDEN", "Cannot follow this user.", 403)

    if not Follow.query.filter_by(follower_id=user.id, following_id=target.id).first():
        db.session.add(Follow(follower_id=user.id, following_id=target.id))
        create_notification(
            recipient_id=target.id,
            actor_id=user.id,
            notification_type="follow",
            summary=f"{user.profile.full_name if user.profile else user.username} started following you.",
            entity_type="user",
            entity_id=user.id,
        )
        db.session.commit()
    return ok({"is_following": True})


@users_bp.delete("/<string:username>/follow")
@active_user_required
def unfollow_user(user: User, username: str):
    target = User.query.filter_by(username=username.lower()).first()
    if not target:
        return error("NOT_FOUND", "User not found.", 404)
    Follow.query.filter_by(follower_id=user.id, following_id=target.id).delete()
    db.session.commit()
    return ok({"is_following": False})


@users_bp.post("/<string:username>/block")
@active_user_required
def block_user(user: User, username: str):
    target = User.query.filter_by(username=username.lower()).first()
    if not target:
        return error("NOT_FOUND", "User not found.", 404)
    if target.id == user.id:
        return error("VALIDATION_ERROR", "You cannot block yourself.")

    if not BlockedUser.query.filter_by(blocker_id=user.id, blocked_id=target.id).first():
        db.session.add(BlockedUser(blocker_id=user.id, blocked_id=target.id))
    Follow.query.filter_by(follower_id=user.id, following_id=target.id).delete()
    Follow.query.filter_by(follower_id=target.id, following_id=user.id).delete()
    db.session.commit()
    return ok({"blocked": True})


@users_bp.delete("/<string:username>/block")
@active_user_required
def unblock_user(user: User, username: str):
    target = User.query.filter_by(username=username.lower()).first()
    if not target:
        return error("NOT_FOUND", "User not found.", 404)
    BlockedUser.query.filter_by(blocker_id=user.id, blocked_id=target.id).delete()
    db.session.commit()
    return ok({"blocked": False})


@users_bp.get("/me/blocked")
@active_user_required
def list_blocked_users(user: User):
    rows = BlockedUser.query.filter_by(blocker_id=user.id).all()
    users = [User.query.get(r.blocked_id) for r in rows]
    return ok([u.to_summary() for u in users if u])
