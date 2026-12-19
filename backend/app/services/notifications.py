from app.extensions import db
from app.models.social import Notification


def create_notification(
    recipient_id: int,
    actor_id: int | None,
    notification_type: str,
    summary: str,
    entity_type: str | None = None,
    entity_id: int | None = None,
) -> None:
    if actor_id is not None and recipient_id == actor_id:
        return
    notif = Notification(
        recipient_id=recipient_id,
        actor_id=actor_id,
        notification_type=notification_type,
        entity_type=entity_type,
        entity_id=entity_id,
        summary=summary,
    )
    db.session.add(notif)
