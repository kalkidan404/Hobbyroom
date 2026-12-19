from datetime import date, datetime, timezone
from flask import Blueprint, request
from app.extensions import db
from app.middleware.auth import active_user_required, get_optional_current_user
from app.models.learning import (
    LearningGoal,
    LearningJourney,
    LearningNote,
    Milestone,
)
from app.models.user import User
from app.utils.responses import created, error, ok

journeys_bp = Blueprint("journeys", __name__, url_prefix="/api/v1/journeys")


def _parse_date(val: str | None) -> date | None:
    if not val:
        return None
    try:
        return date.fromisoformat(val)
    except ValueError:
        return None


def _recompute_journey_status(journey: LearningJourney) -> None:
    milestones = Milestone.query.filter_by(journey_id=journey.id).all()
    if milestones and all(m.is_completed for m in milestones):
        journey.status = "completed"
        if not journey.completed_at:
            journey.completed_at = datetime.now(timezone.utc)
    elif journey.status == "completed":
        journey.status = "active"
        journey.completed_at = None


@journeys_bp.get("")
def list_journeys():
    current = get_optional_current_user()
    username = (request.args.get("username") or "").strip()
    status = (request.args.get("status") or "all").strip()
    hobby_id = request.args.get("hobby_id", type=int)
    space_id = request.args.get("space_id", type=int)

    if username:
        target = User.query.filter_by(username=username.lower()).first()
        if not target:
            return error("NOT_FOUND", "User not found.", 404)
        query = LearningJourney.query.filter_by(user_id=target.id)
        if not current or current.id != target.id:
            query = query.filter_by(visibility="public")
    elif current:
        query = LearningJourney.query.filter_by(user_id=current.id)
    else:
        query = LearningJourney.query.filter_by(visibility="public")

    if status in {"active", "completed", "paused"}:
        query = query.filter_by(status=status)
    if hobby_id:
        query = query.filter_by(hobby_id=hobby_id)
    if space_id:
        query = query.filter_by(hobby_space_id=space_id)

    journeys = query.order_by(LearningJourney.updated_at.desc()).all()
    return ok([j.to_dict(include_details=True) for j in journeys])


@journeys_bp.post("")
@active_user_required
def create_journey(user: User):
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return error("VALIDATION_ERROR", "Journey title is required.")

    visibility = data.get("visibility") or "public"
    if visibility not in {"public", "private"}:
        visibility = "public"

    journey = LearningJourney(
        user_id=user.id,
        hobby_space_id=data.get("hobby_space_id"),
        hobby_id=data.get("hobby_id"),
        title=title,
        description=(data.get("description") or "").strip(),
        visibility=visibility,
        start_date=_parse_date(data.get("start_date")) or date.today(),
        target_date=_parse_date(data.get("target_date")),
    )
    db.session.add(journey)
    db.session.flush()

    for idx, g_title in enumerate(data.get("goals") or []):
        if str(g_title).strip():
            db.session.add(
                LearningGoal(
                    journey_id=journey.id, title=str(g_title).strip(), sort_order=idx
                )
            )

    for idx, m in enumerate(data.get("milestones") or []):
        m_title = m.get("title") if isinstance(m, dict) else str(m)
        if str(m_title).strip():
            db.session.add(
                Milestone(
                    journey_id=journey.id,
                    title=str(m_title).strip(),
                    description=(m.get("description") or "") if isinstance(m, dict) else "",
                    sort_order=idx,
                )
            )

    db.session.commit()
    return created(journey.to_dict(include_details=True))


@journeys_bp.get("/<int:journey_id>")
def get_journey(journey_id: int):
    current = get_optional_current_user()
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.visibility == "private" and (
        not current or current.id != journey.user_id
    ):
        return error("FORBIDDEN", "This learning journey is private.", 403)
    return ok(journey.to_dict(include_details=True))


@journeys_bp.put("/<int:journey_id>")
@active_user_required
def update_journey(user: User, journey_id: int):
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this journey.", 403)

    data = request.get_json(silent=True) or {}
    if "title" in data and (data["title"] or "").strip():
        journey.title = data["title"].strip()
    if "description" in data:
        journey.description = (data["description"] or "").strip()
    if "visibility" in data and data["visibility"] in {"public", "private"}:
        journey.visibility = data["visibility"]
    if "status" in data and data["status"] in {"active", "completed", "paused"}:
        journey.status = data["status"]
    if "target_date" in data:
        journey.target_date = _parse_date(data["target_date"])

    db.session.commit()
    return ok(journey.to_dict(include_details=True))


@journeys_bp.delete("/<int:journey_id>")
@active_user_required
def delete_journey(user: User, journey_id: int):
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.user_id != user.id:
        return error("FORBIDDEN", "You cannot delete this journey.", 403)
    db.session.delete(journey)
    db.session.commit()
    return ok({"deleted": True})


@journeys_bp.post("/<int:journey_id>/milestones")
@active_user_required
def add_milestone(user: User, journey_id: int):
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this journey.", 403)

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return error("VALIDATION_ERROR", "Milestone title is required.")

    sort_order = len(journey.milestones)
    milestone = Milestone(
        journey_id=journey.id,
        title=title,
        description=(data.get("description") or "").strip(),
        evidence_url=data.get("evidence_url"),
        sort_order=sort_order,
    )
    db.session.add(milestone)
    db.session.flush()
    _recompute_journey_status(journey)
    db.session.commit()
    return created(journey.to_dict(include_details=True))


@journeys_bp.put("/<int:journey_id>/milestones/<int:milestone_id>")
@active_user_required
def update_milestone(user: User, journey_id: int, milestone_id: int):
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this journey.", 403)

    milestone = Milestone.query.filter_by(id=milestone_id, journey_id=journey.id).first()
    if not milestone:
        return error("NOT_FOUND", "Milestone not found.", 404)

    data = request.get_json(silent=True) or {}
    if "title" in data and (data["title"] or "").strip():
        milestone.title = data["title"].strip()
    if "description" in data:
        milestone.description = (data["description"] or "").strip()
    if "evidence_url" in data:
        milestone.evidence_url = data["evidence_url"]
    if "is_completed" in data:
        milestone.is_completed = bool(data["is_completed"])
        milestone.completed_at = (
            datetime.now(timezone.utc) if milestone.is_completed else None
        )

    db.session.flush()
    _recompute_journey_status(journey)
    db.session.commit()
    return ok(journey.to_dict(include_details=True))


@journeys_bp.delete("/<int:journey_id>/milestones/<int:milestone_id>")
@active_user_required
def delete_milestone(user: User, journey_id: int, milestone_id: int):
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this journey.", 403)

    milestone = Milestone.query.filter_by(id=milestone_id, journey_id=journey.id).first()
    if not milestone:
        return error("NOT_FOUND", "Milestone not found.", 404)

    db.session.delete(milestone)
    db.session.flush()
    _recompute_journey_status(journey)
    db.session.commit()
    return ok(journey.to_dict(include_details=True))


@journeys_bp.post("/<int:journey_id>/notes")
@active_user_required
def add_note(user: User, journey_id: int):
    journey = LearningJourney.query.get(journey_id)
    if not journey:
        return error("NOT_FOUND", "Learning journey not found.", 404)
    if journey.user_id != user.id:
        return error("FORBIDDEN", "You cannot modify this journey.", 403)

    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content:
        return error("VALIDATION_ERROR", "Note content cannot be empty.")

    note = LearningNote(
        journey_id=journey.id,
        milestone_id=data.get("milestone_id"),
        content=content,
        image_url=data.get("image_url"),
    )
    db.session.add(note)
    db.session.commit()
    return created(journey.to_dict(include_details=True))
