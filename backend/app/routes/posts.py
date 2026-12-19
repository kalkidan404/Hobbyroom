from flask import Blueprint, request
from sqlalchemy import or_
from app.extensions import db
from app.middleware.auth import (
    active_user_required,
    get_optional_current_user,
    is_community_moderator,
)
from app.models.hobby import Community, CommunityMember, Hobby
from app.models.post import Comment, Post, PostMedia, Reaction
from app.models.social import SavedPost
from app.models.user import BlockedUser, Follow, User
from app.services.notifications import create_notification
from app.services.storage import (
    ALLOWED_FOLDERS,
    MediaStorageError,
    MediaValidationError,
    save_uploaded_file,
)
from app.utils.responses import created, error, ok, paginate_query

posts_bp = Blueprint("posts", __name__, url_prefix="/api/v1")


def _serialize_post(post: Post, current_user: User | None) -> dict:
    liked_by_me = False
    saved_by_me = False
    if current_user:
        liked_by_me = (
            Reaction.query.filter_by(post_id=post.id, user_id=current_user.id).first()
            is not None
        )
        saved_by_me = (
            SavedPost.query.filter_by(post_id=post.id, user_id=current_user.id).first()
            is not None
        )
    return {
        "id": post.id,
        "author": post.author.to_summary() if post.author else None,
        "hobby_id": post.hobby_id,
        "hobby_name": post.hobby.name if post.hobby else None,
        "hobby_slug": post.hobby.slug if post.hobby else None,
        "community_id": post.community_id,
        "community_name": post.community.name if post.community else None,
        "community_slug": post.community.slug if post.community else None,
        "title": post.title,
        "body": post.body,
        "post_type": post.post_type,
        "visibility": post.visibility,
        "tags": post.tags or [],
        "media": [m.to_dict() for m in post.media],
        "like_count": len(post.reactions),
        "comment_count": sum(1 for c in post.comments if not c.is_removed),
        "liked_by_me": liked_by_me,
        "saved_by_me": saved_by_me,
        "created_at": post.created_at.isoformat(),
        "updated_at": post.updated_at.isoformat(),
    }


def _serialize_comment(comment: Comment) -> dict:
    return {
        "id": comment.id,
        "post_id": comment.post_id,
        "parent_id": comment.parent_id,
        "author": comment.author.to_summary() if comment.author else None,
        "body": comment.body,
        "created_at": comment.created_at.isoformat(),
        "replies": [
            _serialize_comment(r) for r in comment.replies if not r.is_removed
        ],
    }


def _can_view_post(post: Post, current_user: User | None) -> bool:
    if post.is_removed:
        return False
    if post.visibility == "public":
        return True
    if not current_user:
        return False
    if current_user.id == post.author_id or current_user.role == "admin":
        return True
    if post.visibility == "private":
        return False
    if post.visibility == "followers":
        return (
            Follow.query.filter_by(
                follower_id=current_user.id, following_id=post.author_id
            ).first()
            is not None
        )
    if post.visibility == "community" and post.community_id:
        return (
            CommunityMember.query.filter_by(
                community_id=post.community_id, user_id=current_user.id
            ).first()
            is not None
        )
    return False


@posts_bp.post("/media/upload")
@active_user_required
def upload_media(user: User):
    if "file" not in request.files:
        return error("VALIDATION_ERROR", "No file field found in request.")
    folder = (request.form.get("folder") or request.args.get("folder") or "records").strip().lower()
    if folder not in ALLOWED_FOLDERS:
        return error("VALIDATION_ERROR", "Invalid upload folder.")
    if folder == "communities" and user.role not in {"admin", "moderator"}:
        return error("FORBIDDEN", "Only moderators or admins can upload community assets.", 403)
    try:
        meta = save_uploaded_file(request.files["file"], folder=folder)
        return created(meta)
    except MediaValidationError as exc:
        return error("VALIDATION_ERROR", str(exc), 400)
    except MediaStorageError as exc:
        return error("STORAGE_ERROR", str(exc), 502)


@posts_bp.get("/posts")
def list_posts():
    current = get_optional_current_user()
    feed = (request.args.get("feed") or "foryou").strip()
    hobby_slug = (request.args.get("hobby") or "").strip()
    community_slug = (request.args.get("community") or "").strip()
    username = (request.args.get("username") or "").strip()
    post_type = (request.args.get("post_type") or "").strip()
    q = (request.args.get("q") or "").strip()
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 10, type=int)

    query = Post.query.filter(Post.is_removed.is_(False))

    if current:
        blocked_rows = BlockedUser.query.filter(
            or_(BlockedUser.blocker_id == current.id, BlockedUser.blocked_id == current.id)
        ).all()
        blocked_ids = {
            r.blocked_id if r.blocker_id == current.id else r.blocker_id
            for r in blocked_rows
        }
        if blocked_ids:
            query = query.filter(~Post.author_id.in_(blocked_ids))

    if hobby_slug:
        hobby = Hobby.query.filter_by(slug=hobby_slug).first()
        if hobby:
            query = query.filter(Post.hobby_id == hobby.id)

    if community_slug:
        comm = Community.query.filter_by(slug=community_slug).first()
        if comm:
            query = query.filter(Post.community_id == comm.id)

    if username:
        author = User.query.filter_by(username=username.lower()).first()
        if author:
            query = query.filter(Post.author_id == author.id)
        else:
            return ok([], meta={"page": page, "per_page": per_page, "total": 0, "pages": 0, "has_next": False})

    if post_type:
        query = query.filter(Post.post_type == post_type)

    if q:
        like_q = f"%{q}%"
        query = query.filter(or_(Post.body.ilike(like_q), Post.title.ilike(like_q)))

    if current and feed == "following":
        following_ids = [
            f.following_id for f in Follow.query.filter_by(follower_id=current.id).all()
        ]
        following_ids.append(current.id)
        query = query.filter(Post.author_id.in_(following_ids))
    elif current and feed == "communities":
        comm_ids = [
            m.community_id
            for m in CommunityMember.query.filter_by(user_id=current.id).all()
        ]
        if comm_ids:
            query = query.filter(Post.community_id.in_(comm_ids))

    if not current:
        query = query.filter(Post.visibility == "public")

    items, meta = paginate_query(query.order_by(Post.created_at.desc()), page, per_page)
    visible = [p for p in items if _can_view_post(p, current)]
    return ok([_serialize_post(p, current) for p in visible], meta=meta)


@posts_bp.post("/posts")
@active_user_required
def create_post(user: User):
    data = request.get_json(silent=True) or {}
    body = (data.get("body") or "").strip()
    if not body:
        return error("VALIDATION_ERROR", "Post content cannot be empty.")

    hobby_id = data.get("hobby_id")
    community_id = data.get("community_id")
    visibility = data.get("visibility") or "public"
    if visibility not in {"public", "community", "followers", "private"}:
        visibility = "public"

    post_type = data.get("post_type") or "post"
    if post_type not in {"post", "discussion", "progress"}:
        post_type = "post"

    raw_tags = data.get("tags") or []
    if isinstance(raw_tags, str):
        tags = [t.strip().lstrip("#") for t in raw_tags.split(",") if t.strip()]
    else:
        tags = [str(t).strip().lstrip("#") for t in raw_tags if str(t).strip()]

    post = Post(
        author_id=user.id,
        hobby_id=hobby_id,
        community_id=community_id,
        title=(data.get("title") or "").strip() or None,
        body=body,
        post_type=post_type,
        visibility=visibility,
        tags=tags[:10],
    )
    db.session.add(post)
    db.session.flush()

    media_items = data.get("media") or []
    for idx, m in enumerate(media_items[:6]):
        if m.get("url"):
            db.session.add(
                PostMedia(
                    post_id=post.id,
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

    db.session.commit()
    return created(_serialize_post(post, user))


@posts_bp.get("/posts/<int:post_id>")
def get_post(post_id: int):
    current = get_optional_current_user()
    post = Post.query.get(post_id)
    if not post or not _can_view_post(post, current):
        return error("NOT_FOUND", "Post not found.", 404)
    return ok(_serialize_post(post, current))


@posts_bp.put("/posts/<int:post_id>")
@active_user_required
def update_post(user: User, post_id: int):
    post = Post.query.get(post_id)
    if not post or post.is_removed:
        return error("NOT_FOUND", "Post not found.", 404)
    if post.author_id != user.id and user.role != "admin":
        return error("FORBIDDEN", "You cannot edit this post.", 403)
    data = request.get_json(silent=True) or {}
    if "body" in data and (data["body"] or "").strip():
        post.body = data["body"].strip()
    if "title" in data:
        post.title = (data["title"] or "").strip() or None
    if "visibility" in data and data["visibility"] in {
        "public",
        "community",
        "followers",
        "private",
    }:
        post.visibility = data["visibility"]
    db.session.commit()
    return ok(_serialize_post(post, user))


@posts_bp.delete("/posts/<int:post_id>")
@active_user_required
def delete_post(user: User, post_id: int):
    post = Post.query.get(post_id)
    if not post or post.is_removed:
        return error("NOT_FOUND", "Post not found.", 404)
    if post.author_id != user.id and not is_community_moderator(user, post.community_id):
        return error("FORBIDDEN", "You cannot delete this post.", 403)
    post.is_removed = True
    db.session.commit()
    return ok({"deleted": True})


@posts_bp.post("/posts/<int:post_id>/like")
@active_user_required
def like_post(user: User, post_id: int):
    post = Post.query.get(post_id)
    if not post or not _can_view_post(post, user):
        return error("NOT_FOUND", "Post not found.", 404)
    if not Reaction.query.filter_by(post_id=post.id, user_id=user.id).first():
        db.session.add(Reaction(post_id=post.id, user_id=user.id))
        create_notification(
            recipient_id=post.author_id,
            actor_id=user.id,
            notification_type="like",
            summary=f"{user.profile.full_name if user.profile else user.username} liked your post.",
            entity_type="post",
            entity_id=post.id,
        )
        db.session.commit()
    return ok({"liked_by_me": True, "like_count": len(post.reactions)})


@posts_bp.delete("/posts/<int:post_id>/like")
@active_user_required
def unlike_post(user: User, post_id: int):
    post = Post.query.get(post_id)
    if not post:
        return error("NOT_FOUND", "Post not found.", 404)
    Reaction.query.filter_by(post_id=post.id, user_id=user.id).delete()
    db.session.commit()
    return ok({"liked_by_me": False, "like_count": len(post.reactions)})


@posts_bp.get("/posts/<int:post_id>/comments")
def list_comments(post_id: int):
    current = get_optional_current_user()
    post = Post.query.get(post_id)
    if not post or not _can_view_post(post, current):
        return error("NOT_FOUND", "Post not found.", 404)
    top_level = (
        Comment.query.filter_by(post_id=post.id, parent_id=None, is_removed=False)
        .order_by(Comment.created_at.asc())
        .all()
    )
    return ok([_serialize_comment(c) for c in top_level])


@posts_bp.post("/posts/<int:post_id>/comments")
@active_user_required
def create_comment(user: User, post_id: int):
    post = Post.query.get(post_id)
    if not post or not _can_view_post(post, user):
        return error("NOT_FOUND", "Post not found.", 404)
    data = request.get_json(silent=True) or {}
    body = (data.get("body") or "").strip()
    if not body:
        return error("VALIDATION_ERROR", "Comment cannot be empty.")
    parent_id = data.get("parent_id")
    if parent_id:
        parent = Comment.query.filter_by(id=parent_id, post_id=post.id).first()
        if not parent:
            return error("NOT_FOUND", "Parent comment not found.", 404)

    comment = Comment(
        post_id=post.id, author_id=user.id, parent_id=parent_id, body=body
    )
    db.session.add(comment)
    create_notification(
        recipient_id=post.author_id,
        actor_id=user.id,
        notification_type="comment",
        summary=f"{user.profile.full_name if user.profile else user.username} commented on your post.",
        entity_type="post",
        entity_id=post.id,
    )
    db.session.commit()
    return created(_serialize_comment(comment))


@posts_bp.delete("/posts/comments/<int:comment_id>")
@active_user_required
def delete_comment(user: User, comment_id: int):
    comment = Comment.query.get(comment_id)
    if not comment or comment.is_removed:
        return error("NOT_FOUND", "Comment not found.", 404)
    if comment.author_id != user.id and not is_community_moderator(
        user, comment.post.community_id if comment.post else None
    ):
        return error("FORBIDDEN", "You cannot delete this comment.", 403)
    comment.is_removed = True
    db.session.commit()
    return ok({"deleted": True})
