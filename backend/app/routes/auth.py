import secrets
from datetime import datetime, timedelta, timezone
from flask import Blueprint, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    get_jwt_identity,
    jwt_required,
)
from app.extensions import db, limiter
from app.middleware.auth import active_user_required
from app.models.hobby import Community, CommunityMember, Hobby, UserHobby
from app.models.user import Follow, User, UserProfile
from app.services.notifications import create_notification
from app.utils.responses import created, error, ok
from app.utils.validators import is_valid_email, is_valid_username

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


def _serialize_me(user: User) -> dict:
    joined_hobbies = [
        uh.hobby.to_dict() for uh in user.user_hobbies if uh.hobby is not None
    ]
    memberships = CommunityMember.query.filter_by(user_id=user.id).all()
    joined_communities = [
        m.community.to_dict(current_user_id=user.id)
        for m in memberships
        if m.community is not None
    ]
    profile = user.profile
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "role": user.role,
        "onboarding_completed": user.onboarding_completed,
        "full_name": profile.full_name if profile else user.username,
        "bio": profile.bio if profile else "",
        "location": profile.location if profile else "",
        "avatar_url": profile.avatar_url if profile else None,
        "cover_url": profile.cover_url if profile else None,
        "profile_visibility": profile.profile_visibility if profile else "public",
        "allow_messages_from": profile.allow_messages_from if profile else "everyone",
        "hobbies": joined_hobbies,
        "communities": joined_communities,
        "created_at": user.created_at.isoformat(),
    }


@auth_bp.post("/register")
@limiter.limit("10 per minute")
def register():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    username = (data.get("username") or "").strip().lower()
    full_name = (data.get("full_name") or "").strip()
    password = data.get("password") or ""

    if not is_valid_email(email):
        return error("VALIDATION_ERROR", "Please enter a valid email address.")
    if not is_valid_username(username):
        return error(
            "VALIDATION_ERROR",
            "Username must be 3-30 characters using letters, numbers, or underscores.",
        )
    if len(full_name) < 2:
        return error("VALIDATION_ERROR", "Full name must be at least 2 characters.")
    if len(password) < 8:
        return error("VALIDATION_ERROR", "Password must be at least 8 characters.")

    if User.query.filter_by(email=email).first():
        return error("CONFLICT", "An account with this email already exists.", 409)
    if User.query.filter_by(username=username).first():
        return error("CONFLICT", "This username is already taken.", 409)

    user = User(email=email, username=username, role="user", onboarding_completed=False)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    profile = UserProfile(user_id=user.id, full_name=full_name)
    db.session.add(profile)
    db.session.commit()

    access_token = create_access_token(identity=str(user.id))
    refresh_token = create_refresh_token(identity=str(user.id))
    return created(
        {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "user": _serialize_me(user),
        }
    )


@auth_bp.post("/login")
@limiter.limit("20 per minute")
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("email") or data.get("identifier") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter(
        (User.email == identifier) | (User.username == identifier)
    ).first()

    if not user or not user.check_password(password):
        return error("INVALID_CREDENTIALS", "Invalid email/username or password.", 401)
    if user.is_suspended:
        return error("ACCOUNT_SUSPENDED", "This account has been suspended.", 403)

    access_token = create_access_token(identity=str(user.id))
    refresh_token = create_refresh_token(identity=str(user.id))
    return ok(
        {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "user": _serialize_me(user),
        }
    )


@auth_bp.post("/refresh")
@jwt_required(refresh=True)
def refresh():
    identity = get_jwt_identity()
    user = User.query.get(int(identity))
    if not user or user.is_suspended or not user.is_active:
        return error("UNAUTHORIZED", "Session is no longer valid.", 401)
    access_token = create_access_token(identity=str(user.id))
    return ok({"access_token": access_token})


@auth_bp.post("/logout")
def logout():
    return ok({"logged_out": True})


@auth_bp.post("/forgot-password")
@limiter.limit("5 per minute")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    user = User.query.filter_by(email=email).first()
    if user:
        user.reset_token = secrets.token_urlsafe(32)
        user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
        db.session.commit()
    return ok(
        {
            "message": "If an account exists for that email, a password reset link has been prepared."
        }
    )


@auth_bp.post("/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    token = (data.get("token") or "").strip()
    new_password = data.get("password") or ""
    if len(new_password) < 8:
        return error("VALIDATION_ERROR", "Password must be at least 8 characters.")
    user = User.query.filter_by(reset_token=token).first()
    if (
        not user
        or not user.reset_token_expires_at
        or user.reset_token_expires_at < datetime.now(timezone.utc)
    ):
        return error("INVALID_TOKEN", "Reset token is invalid or expired.", 400)
    user.set_password(new_password)
    user.reset_token = None
    user.reset_token_expires_at = None
    db.session.commit()
    return ok({"message": "Password updated successfully."})


@auth_bp.get("/me")
@active_user_required
def me(user: User):
    return ok(_serialize_me(user))


@auth_bp.post("/onboarding")
@active_user_required
def complete_onboarding(user: User):
    data = request.get_json(silent=True) or {}
    hobby_ids = data.get("hobby_ids") or []
    community_ids = data.get("community_ids") or []
    follow_usernames = data.get("follow_usernames") or []

    if user.profile:
        if "bio" in data:
            user.profile.bio = (data.get("bio") or "").strip()
        if "location" in data:
            user.profile.location = (data.get("location") or "").strip()
        if data.get("avatar_url"):
            user.profile.avatar_url = data.get("avatar_url")

    if hobby_ids:
        UserHobby.query.filter_by(user_id=user.id).delete()
        for hid in hobby_ids:
            if Hobby.query.get(hid):
                db.session.add(UserHobby(user_id=user.id, hobby_id=hid))

    for cid in community_ids:
        if Community.query.get(cid) and not CommunityMember.query.filter_by(
            community_id=cid, user_id=user.id
        ).first():
            db.session.add(CommunityMember(community_id=cid, user_id=user.id))

    for uname in follow_usernames:
        target = User.query.filter_by(username=uname).first()
        if target and target.id != user.id and not Follow.query.filter_by(
            follower_id=user.id, following_id=target.id
        ).first():
            db.session.add(Follow(follower_id=user.id, following_id=target.id))
            create_notification(
                recipient_id=target.id,
                actor_id=user.id,
                notification_type="follow",
                summary=f"{user.profile.full_name if user.profile else user.username} started following you.",
                entity_type="user",
                entity_id=user.id,
            )

    user.onboarding_completed = True
    db.session.commit()
    return ok(_serialize_me(user))
