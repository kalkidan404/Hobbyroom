from flask import Blueprint, request
from sqlalchemy import func
from app.extensions import db
from app.middleware.auth import active_user_required, get_optional_current_user
from app.models.hobby import Category, Community, CommunityMember, Hobby
from app.models.user import User
from app.utils.responses import error, ok, paginate_query

hobbies_bp = Blueprint("hobbies", __name__, url_prefix="/api/v1")


@hobbies_bp.get("/categories")
def list_categories():
    cats = Category.query.order_by(Category.sort_order.asc(), Category.name.asc()).all()
    return ok([c.to_dict() for c in cats])


@hobbies_bp.get("/categories/<string:slug>")
def get_category(slug: str):
    current = get_optional_current_user()
    cat = Category.query.filter_by(slug=slug).first()
    if not cat:
        return error("NOT_FOUND", "Category not found.", 404)
    hobbies = [h.to_dict() for h in cat.hobbies]
    hobby_ids = [h.id for h in cat.hobbies]
    communities = (
        Community.query.filter(Community.hobby_id.in_(hobby_ids)).all()
        if hobby_ids
        else []
    )
    data = cat.to_dict()
    data["hobbies"] = hobbies
    data["communities"] = [
        c.to_dict(current_user_id=current.id if current else None) for c in communities
    ]
    return ok(data)


@hobbies_bp.get("/hobbies")
def list_hobbies():
    category_slug = (request.args.get("category") or "").strip()
    query = Hobby.query
    if category_slug:
        cat = Category.query.filter_by(slug=category_slug).first()
        if cat:
            query = query.filter_by(category_id=cat.id)
    hobbies = query.order_by(Hobby.name.asc()).all()
    return ok([h.to_dict() for h in hobbies])


@hobbies_bp.get("/hobbies/<string:slug>")
def get_hobby(slug: str):
    current = get_optional_current_user()
    hobby = Hobby.query.filter_by(slug=slug).first()
    if not hobby:
        return error("NOT_FOUND", "Hobby not found.", 404)
    data = hobby.to_dict()
    data["communities"] = [
        c.to_dict(current_user_id=current.id if current else None)
        for c in hobby.communities
    ]
    return ok(data)


@hobbies_bp.get("/communities")
def list_communities():
    current = get_optional_current_user()
    category_slug = (request.args.get("category") or "").strip()
    hobby_slug = (request.args.get("hobby") or "").strip()
    q = (request.args.get("q") or "").strip()
    tab = (request.args.get("tab") or "popular").strip()
    sort = (request.args.get("sort") or "recommended").strip()
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 18, type=int)

    query = Community.query.join(Hobby)
    if category_slug:
        cat = Category.query.filter_by(slug=category_slug).first()
        if cat:
            query = query.filter(Hobby.category_id == cat.id)
    if hobby_slug:
        query = query.filter(Hobby.slug == hobby_slug)
    if q:
        like_q = f"%{q}%"
        query = query.filter(
            (Community.name.ilike(like_q)) | (Community.description.ilike(like_q))
        )

    if tab == "new" or sort == "newest":
        query = query.order_by(Community.created_at.desc())
    elif tab == "popular" or sort == "popular":
        query = (
            query.outerjoin(CommunityMember)
            .group_by(Community.id)
            .order_by(func.count(CommunityMember.id).desc())
        )
    else:
        query = query.order_by(Community.is_featured.desc(), Community.created_at.desc())

    items, meta = paginate_query(query, page, per_page)
    return ok(
        [c.to_dict(current_user_id=current.id if current else None) for c in items],
        meta=meta,
    )


@hobbies_bp.get("/communities/my")
@active_user_required
def my_communities(user: User):
    memberships = CommunityMember.query.filter_by(user_id=user.id).all()
    return ok(
        [
            m.community.to_dict(current_user_id=user.id)
            for m in memberships
            if m.community is not None
        ]
    )


@hobbies_bp.get("/communities/<string:slug>")
def get_community(slug: str):
    current = get_optional_current_user()
    community = Community.query.filter_by(slug=slug).first()
    if not community:
        return error("NOT_FOUND", "Community not found.", 404)
    return ok(community.to_dict(current_user_id=current.id if current else None))


@hobbies_bp.post("/communities/<string:slug>/join")
@active_user_required
def join_community(user: User, slug: str):
    community = Community.query.filter_by(slug=slug).first()
    if not community:
        return error("NOT_FOUND", "Community not found.", 404)
    if not CommunityMember.query.filter_by(
        community_id=community.id, user_id=user.id
    ).first():
        db.session.add(CommunityMember(community_id=community.id, user_id=user.id))
        db.session.commit()
    return ok(community.to_dict(current_user_id=user.id))


@hobbies_bp.delete("/communities/<string:slug>/join")
@active_user_required
def leave_community(user: User, slug: str):
    community = Community.query.filter_by(slug=slug).first()
    if not community:
        return error("NOT_FOUND", "Community not found.", 404)
    CommunityMember.query.filter_by(
        community_id=community.id, user_id=user.id
    ).delete()
    db.session.commit()
    return ok(community.to_dict(current_user_id=user.id))


@hobbies_bp.get("/communities/<string:slug>/members")
def list_community_members(slug: str):
    community = Community.query.filter_by(slug=slug).first()
    if not community:
        return error("NOT_FOUND", "Community not found.", 404)
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 24, type=int)
    query = CommunityMember.query.filter_by(community_id=community.id).order_by(
        CommunityMember.joined_at.desc()
    )
    items, meta = paginate_query(query, page, per_page)
    return ok(
        [
            {
                **m.user.to_summary(),
                "joined_at": m.joined_at.isoformat(),
            }
            for m in items
            if m.user
        ],
        meta=meta,
    )
