from datetime import datetime, timezone
from flask import Blueprint, request
from sqlalchemy import or_
from app.extensions import db
from app.middleware.auth import role_required
from app.models.hobby import Category, Community, CommunityModerator, Hobby
from app.models.post import Comment, Post
from app.models.social import Report
from app.models.user import User, UserProfile
from app.utils.responses import created, error, ok
from app.utils.validators import slugify

admin_bp = Blueprint("admin", __name__, url_prefix="/api/v1/admin")


@admin_bp.get("/stats")
@role_required("admin", "moderator")
def get_stats(user: User):
    return ok(
        {
            "total_users": User.query.count(),
            "active_users": User.query.filter_by(is_active=True, is_suspended=False).count(),
            "total_communities": Community.query.count(),
            "total_posts": Post.query.filter_by(is_removed=False).count(),
            "pending_reports": Report.query.filter_by(status="pending").count(),
        }
    )


@admin_bp.get("/users")
@role_required("admin")
def list_admin_users(user: User):
    q = (request.args.get("q") or "").strip()
    query = User.query.join(UserProfile)
    if q:
        like_q = f"%{q}%"
        query = query.filter(
            or_(
                User.username.ilike(like_q),
                User.email.ilike(like_q),
                UserProfile.full_name.ilike(like_q),
            )
        )
    users = query.order_by(User.created_at.desc()).limit(100).all()
    return ok(
        [
            {
                **u.to_summary(),
                "email": u.email,
                "is_suspended": u.is_suspended,
                "is_active": u.is_active,
            }
            for u in users
        ]
    )


@admin_bp.patch("/users/<int:user_id>/suspend")
@role_required("admin")
def suspend_user(admin_user: User, user_id: int):
    target = User.query.get(user_id)
    if not target:
        return error("NOT_FOUND", "User not found.", 404)
    if target.id == admin_user.id:
        return error("VALIDATION_ERROR", "You cannot suspend yourself.")
    target.is_suspended = True
    db.session.commit()
    return ok({"id": target.id, "is_suspended": True})


@admin_bp.patch("/users/<int:user_id>/restore")
@role_required("admin")
def restore_user(admin_user: User, user_id: int):
    target = User.query.get(user_id)
    if not target:
        return error("NOT_FOUND", "User not found.", 404)
    target.is_suspended = False
    db.session.commit()
    return ok({"id": target.id, "is_suspended": False})


@admin_bp.patch("/users/<int:user_id>/role")
@role_required("admin")
def update_user_role(admin_user: User, user_id: int):
    target = User.query.get(user_id)
    if not target:
        return error("NOT_FOUND", "User not found.", 404)
    data = request.get_json(silent=True) or {}
    role = data.get("role")
    if role not in {"user", "moderator", "admin"}:
        return error("VALIDATION_ERROR", "Invalid role.")
    target.role = role
    db.session.commit()
    return ok({"id": target.id, "role": target.role})


@admin_bp.post("/categories")
@role_required("admin")
def create_category(user: User):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return error("VALIDATION_ERROR", "Category name is required.")
    slug = slugify(name)
    if Category.query.filter_by(slug=slug).first():
        return error("CONFLICT", "Category already exists.", 409)
    cat = Category(
        name=name,
        slug=slug,
        description=(data.get("description") or "").strip(),
        icon=(data.get("icon") or "sparkles").strip(),
    )
    db.session.add(cat)
    db.session.commit()
    return created(cat.to_dict())


@admin_bp.delete("/categories/<int:cat_id>")
@role_required("admin")
def delete_category(user: User, cat_id: int):
    cat = Category.query.get(cat_id)
    if not cat:
        return error("NOT_FOUND", "Category not found.", 404)
    db.session.delete(cat)
    db.session.commit()
    return ok({"deleted": True})


@admin_bp.post("/hobbies")
@role_required("admin")
def create_hobby(user: User):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    category_id = data.get("category_id")
    if not name or not category_id:
        return error("VALIDATION_ERROR", "Name and category_id are required.")
    slug = slugify(name)
    if Hobby.query.filter_by(slug=slug).first():
        return error("CONFLICT", "Hobby already exists.", 409)
    hobby = Hobby(
        name=name,
        slug=slug,
        category_id=category_id,
        description=(data.get("description") or "").strip(),
        cover_url=data.get("cover_url"),
    )
    db.session.add(hobby)
    db.session.commit()
    return created(hobby.to_dict())


@admin_bp.delete("/hobbies/<int:hobby_id>")
@role_required("admin")
def delete_hobby(user: User, hobby_id: int):
    hobby = Hobby.query.get(hobby_id)
    if not hobby:
        return error("NOT_FOUND", "Hobby not found.", 404)
    db.session.delete(hobby)
    db.session.commit()
    return ok({"deleted": True})


@admin_bp.post("/communities")
@role_required("admin")
def create_community(user: User):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    hobby_id = data.get("hobby_id")
    if not name or not hobby_id:
        return error("VALIDATION_ERROR", "Name and hobby_id are required.")
    slug = slugify(name)
    if Community.query.filter_by(slug=slug).first():
        return error("CONFLICT", "Community already exists.", 409)
    comm = Community(
        name=name,
        slug=slug,
        hobby_id=hobby_id,
        description=(data.get("description") or "").strip(),
        cover_url=data.get("cover_url"),
        created_by=user.id,
    )
    db.session.add(comm)
    db.session.commit()
    return created(comm.to_dict(current_user_id=user.id))


@admin_bp.post("/communities/<int:comm_id>/moderators")
@role_required("admin")
def assign_moderator(user: User, comm_id: int):
    data = request.get_json(silent=True) or {}
    target_id = data.get("user_id")
    if not Community.query.get(comm_id) or not User.query.get(target_id):
        return error("NOT_FOUND", "Community or user not found.", 404)
    if not CommunityModerator.query.filter_by(
        community_id=comm_id, user_id=target_id
    ).first():
        db.session.add(CommunityModerator(community_id=comm_id, user_id=target_id))
        db.session.commit()
    return ok({"assigned": True})


@admin_bp.get("/reports")
@role_required("admin", "moderator")
def list_reports(user: User):
    status = (request.args.get("status") or "pending").strip()
    query = Report.query
    if status != "all":
        query = query.filter_by(status=status)
    reports = query.order_by(Report.created_at.desc()).all()
    return ok(
        [
            {
                "id": r.id,
                "target_type": r.target_type,
                "target_id": r.target_id,
                "reason": r.reason,
                "details": r.details,
                "status": r.status,
                "resolution_note": r.resolution_note,
                "reporter": r.reporter.to_summary() if r.reporter else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in reports
        ]
    )


@admin_bp.patch("/reports/<int:report_id>")
@role_required("admin", "moderator")
def resolve_report(user: User, report_id: int):
    report = Report.query.get(report_id)
    if not report:
        return error("NOT_FOUND", "Report not found.", 404)

    data = request.get_json(silent=True) or {}
    action = data.get("action") or "resolve"
    report.status = "dismissed" if action == "dismiss" else "resolved"
    report.reviewed_by = user.id
    report.resolution_note = (data.get("resolution_note") or "").strip()
    report.resolved_at = datetime.now(timezone.utc)

    if data.get("remove_content"):
        if report.target_type == "post":
            post = Post.query.get(report.target_id)
            if post:
                post.is_removed = True
        elif report.target_type == "comment":
            comment = Comment.query.get(report.target_id)
            if comment:
                comment.is_removed = True

    db.session.commit()
    return ok({"id": report.id, "status": report.status})
