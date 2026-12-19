from datetime import datetime, timezone
from flask import Blueprint, request
from sqlalchemy import or_
from app.extensions import db
from app.middleware.auth import active_user_required
from app.models.social import (
    Conversation,
    ConversationMember,
    Message,
    Notification,
    Report,
)
from app.models.user import BlockedUser, Follow, User
from app.services.notifications import create_notification
from app.utils.responses import created, error, ok

social_bp = Blueprint("social", __name__, url_prefix="/api/v1")


def _is_blocked_between(u1_id: int, u2_id: int) -> bool:
    return (
        BlockedUser.query.filter(
            or_(
                (BlockedUser.blocker_id == u1_id) & (BlockedUser.blocked_id == u2_id),
                (BlockedUser.blocker_id == u2_id) & (BlockedUser.blocked_id == u1_id),
            )
        ).first()
        is not None
    )


@social_bp.get("/inbox/conversations")
@active_user_required
def list_conversations(user: User):
    memberships = ConversationMember.query.filter_by(user_id=user.id).all()
    results = []
    for m in memberships:
        conv = m.conversation
        other_member = next(
            (cm for cm in conv.members if cm.user_id != user.id), None
        )
        other_user = other_member.user if other_member else None
        last_msg = conv.messages[-1] if conv.messages else None
        unread_count = 0
        for msg in conv.messages:
            if msg.sender_id != user.id and (
                m.last_read_at is None or msg.created_at > m.last_read_at
            ):
                unread_count += 1
        results.append(
            {
                "id": conv.id,
                "participant": other_user.to_summary() if other_user else None,
                "last_message": last_msg.to_dict() if last_msg else None,
                "unread_count": unread_count,
                "updated_at": conv.updated_at.isoformat(),
            }
        )
    results.sort(key=lambda x: x["updated_at"], reverse=True)
    return ok(results)


@social_bp.post("/inbox/conversations")
@active_user_required
def start_conversation(user: User):
    data = request.get_json(silent=True) or {}
    username = (data.get("recipient_username") or "").strip().lower()
    target = User.query.filter_by(username=username, is_active=True).first()
    if not target or target.is_suspended:
        return error("NOT_FOUND", "Recipient not found.", 404)
    if target.id == user.id:
        return error("VALIDATION_ERROR", "Cannot start a conversation with yourself.")
    if _is_blocked_between(user.id, target.id):
        return error("FORBIDDEN", "Messaging is unavailable with this user.", 403)

    if target.profile:
        pref = target.profile.allow_messages_from
        if pref == "none":
            return error("FORBIDDEN", "This user is not accepting messages.", 403)
        if pref == "following" and not Follow.query.filter_by(
            follower_id=target.id, following_id=user.id
        ).first():
            return error(
                "FORBIDDEN",
                "This user only accepts messages from people they follow.",
                403,
            )

    my_convs = {
        m.conversation_id for m in ConversationMember.query.filter_by(user_id=user.id).all()
    }
    target_convs = {
        m.conversation_id
        for m in ConversationMember.query.filter_by(user_id=target.id).all()
    }
    shared = my_convs & target_convs
    if shared:
        conv_id = next(iter(shared))
        return ok({"id": conv_id, "participant": target.to_summary()})

    conv = Conversation()
    db.session.add(conv)
    db.session.flush()
    db.session.add(
        ConversationMember(
            conversation_id=conv.id,
            user_id=user.id,
            last_read_at=datetime.now(timezone.utc),
        )
    )
    db.session.add(ConversationMember(conversation_id=conv.id, user_id=target.id))
    db.session.commit()
    return created({"id": conv.id, "participant": target.to_summary()})


@social_bp.get("/inbox/conversations/<int:conv_id>/messages")
@active_user_required
def get_messages(user: User, conv_id: int):
    member = ConversationMember.query.filter_by(
        conversation_id=conv_id, user_id=user.id
    ).first()
    if not member:
        return error("FORBIDDEN", "You do not have access to this conversation.", 403)

    member.last_read_at = datetime.now(timezone.utc)
    db.session.commit()
    messages = (
        Message.query.filter_by(conversation_id=conv_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return ok([m.to_dict() for m in messages])


@social_bp.post("/inbox/conversations/<int:conv_id>/messages")
@active_user_required
def send_message(user: User, conv_id: int):
    member = ConversationMember.query.filter_by(
        conversation_id=conv_id, user_id=user.id
    ).first()
    if not member:
        return error("FORBIDDEN", "You do not have access to this conversation.", 403)

    other = ConversationMember.query.filter(
        ConversationMember.conversation_id == conv_id,
        ConversationMember.user_id != user.id,
    ).first()
    if other and _is_blocked_between(user.id, other.user_id):
        return error("FORBIDDEN", "Cannot send message to this user.", 403)

    data = request.get_json(silent=True) or {}
    body = (data.get("body") or "").strip()
    attachment_url = data.get("attachment_url")
    if not body and not attachment_url:
        return error("VALIDATION_ERROR", "Message cannot be empty.")

    msg = Message(
        conversation_id=conv_id,
        sender_id=user.id,
        body=body,
        attachment_url=attachment_url,
    )
    db.session.add(msg)
    conv = member.conversation
    conv.updated_at = datetime.now(timezone.utc)
    member.last_read_at = datetime.now(timezone.utc)

    if other:
        create_notification(
            recipient_id=other.user_id,
            actor_id=user.id,
            notification_type="message",
            summary=f"New message from {user.profile.full_name if user.profile else user.username}.",
            entity_type="conversation",
            entity_id=conv_id,
        )

    db.session.commit()
    return created(msg.to_dict())


@social_bp.get("/notifications")
@active_user_required
def list_notifications(user: User):
    filt = (request.args.get("filter") or "all").strip()
    query = Notification.query.filter_by(recipient_id=user.id)
    if filt == "unread":
        query = query.filter_by(is_read=False)
    items = query.order_by(Notification.created_at.desc()).limit(50).all()
    unread_count = Notification.query.filter_by(
        recipient_id=user.id, is_read=False
    ).count()
    return ok({"items": [n.to_dict() for n in items], "unread_count": unread_count})


@social_bp.post("/notifications/<int:notif_id>/read")
@active_user_required
def mark_notification_read(user: User, notif_id: int):
    notif = Notification.query.filter_by(id=notif_id, recipient_id=user.id).first()
    if not notif:
        return error("NOT_FOUND", "Notification not found.", 404)
    notif.is_read = True
    db.session.commit()
    return ok(notif.to_dict())


@social_bp.post("/notifications/read-all")
@active_user_required
def mark_all_notifications_read(user: User):
    Notification.query.filter_by(recipient_id=user.id, is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
    return ok({"marked_all": True})


@social_bp.get("/settings")
@active_user_required
def get_settings(user: User):
    p = user.profile
    return ok(
        {
            "email": user.email,
            "username": user.username,
            "full_name": p.full_name if p else user.username,
            "bio": p.bio if p else "",
            "location": p.location if p else "",
            "profile_visibility": p.profile_visibility if p else "public",
            "allow_messages_from": p.allow_messages_from if p else "everyone",
            "notify_likes": p.notify_likes if p else True,
            "notify_comments": p.notify_comments if p else True,
            "notify_followers": p.notify_followers if p else True,
            "notify_messages": p.notify_messages if p else True,
            "notify_challenges": p.notify_challenges if p else True,
        }
    )


@social_bp.put("/settings")
@active_user_required
def update_settings(user: User):
    data = request.get_json(silent=True) or {}
    p = user.profile
    if p:
        for field in (
            "profile_visibility",
            "allow_messages_from",
            "full_name",
            "bio",
            "location",
        ):
            if field in data and data[field] is not None:
                setattr(p, field, data[field])
        for bool_field in (
            "notify_likes",
            "notify_comments",
            "notify_followers",
            "notify_messages",
            "notify_challenges",
        ):
            if bool_field in data:
                setattr(p, bool_field, bool(data[bool_field]))
    db.session.commit()
    return get_settings.__wrapped__(user) if hasattr(get_settings, "__wrapped__") else ok({"updated": True})


@social_bp.put("/settings/password")
@active_user_required
def change_password(user: User):
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""
    if not user.check_password(current_pw):
        return error("INVALID_CREDENTIALS", "Current password is incorrect.", 400)
    if len(new_pw) < 8:
        return error("VALIDATION_ERROR", "New password must be at least 8 characters.")
    user.set_password(new_pw)
    db.session.commit()
    return ok({"message": "Password changed successfully."})


@social_bp.post("/reports")
@active_user_required
def submit_report(user: User):
    data = request.get_json(silent=True) or {}
    target_type = (data.get("target_type") or "").strip()
    target_id = data.get("target_id")
    reason = (data.get("reason") or "").strip()
    if target_type not in {"post", "comment", "user", "resource"} or not target_id or not reason:
        return error("VALIDATION_ERROR", "Target type, target ID, and reason are required.")

    report = Report(
        reporter_id=user.id,
        target_type=target_type,
        target_id=int(target_id),
        community_id=data.get("community_id"),
        reason=reason,
        details=(data.get("details") or "").strip(),
    )
    db.session.add(report)
    db.session.commit()
    return created({"id": report.id, "status": report.status})
