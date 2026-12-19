from functools import wraps
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from app.models.hobby import CommunityModerator
from app.models.user import User
from app.utils.responses import error


def get_optional_current_user() -> User | None:
    try:
        verify_jwt_in_request(optional=True)
        identity = get_jwt_identity()
        if not identity:
            return None
        user = User.query.get(int(identity))
        if user and not user.is_suspended and user.is_active:
            return user
    except Exception:
        return None
    return None


def active_user_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request()
        identity = get_jwt_identity()
        user = User.query.get(int(identity)) if identity else None
        if not user or not user.is_active:
            return error("UNAUTHORIZED", "Authentication required.", 401)
        if user.is_suspended:
            return error("ACCOUNT_SUSPENDED", "This account has been suspended.", 403)
        return fn(user, *args, **kwargs)

    return wrapper


def role_required(*roles: str):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            identity = get_jwt_identity()
            user = User.query.get(int(identity)) if identity else None
            if not user or not user.is_active:
                return error("UNAUTHORIZED", "Authentication required.", 401)
            if user.is_suspended:
                return error("ACCOUNT_SUSPENDED", "This account has been suspended.", 403)
            if user.role not in roles:
                return error("FORBIDDEN", "Insufficient permissions.", 403)
            return fn(user, *args, **kwargs)

        return wrapper

    return decorator


def is_community_moderator(user: User, community_id: int | None) -> bool:
    if user.role == "admin":
        return True
    if community_id is None:
        return False
    return (
        CommunityModerator.query.filter_by(
            community_id=community_id, user_id=user.id
        ).first()
        is not None
    )
