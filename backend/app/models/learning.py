from app.extensions import db
from app.models.user import utcnow


class LearningJourney(db.Model):
    __tablename__ = "learning_journeys"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hobby_space_id = db.Column(
        db.Integer, db.ForeignKey("hobby_spaces.id", ondelete="SET NULL"), nullable=True, index=True
    )
    hobby_id = db.Column(
        db.Integer, db.ForeignKey("hobbies.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    status = db.Column(
        db.String(20), nullable=False, default="active"
    )  # active | completed | paused
    visibility = db.Column(
        db.String(20), nullable=False, default="public"
    )  # public | private
    start_date = db.Column(db.Date, nullable=True)
    target_date = db.Column(db.Date, nullable=True)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user = db.relationship("User", back_populates="journeys")
    hobby = db.relationship("Hobby")
    goals = db.relationship(
        "LearningGoal",
        back_populates="journey",
        cascade="all, delete-orphan",
        order_by="LearningGoal.sort_order",
    )
    milestones = db.relationship(
        "Milestone",
        back_populates="journey",
        cascade="all, delete-orphan",
        order_by="Milestone.sort_order",
    )
    notes = db.relationship(
        "LearningNote",
        back_populates="journey",
        cascade="all, delete-orphan",
        order_by="LearningNote.created_at.desc()",
    )

    @property
    def progress_percent(self) -> int:
        total = len(self.milestones)
        if total == 0:
            return 0
        completed = sum(1 for m in self.milestones if m.is_completed)
        return round((completed / total) * 100)

    def to_dict(self, include_details: bool = False) -> dict:
        total_milestones = len(self.milestones)
        completed_milestones = sum(1 for m in self.milestones if m.is_completed)
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "hobby_space_id": self.hobby_space_id,
            "author": self.user.to_summary() if self.user else None,
            "hobby_id": self.hobby_id,
            "hobby_name": self.hobby.name if self.hobby else None,
            "hobby_slug": self.hobby.slug if self.hobby else None,
            "title": self.title,
            "description": self.description,
            "status": self.status,
            "visibility": self.visibility,
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "target_date": self.target_date.isoformat() if self.target_date else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "progress_percent": self.progress_percent,
            "total_milestones": total_milestones,
            "completed_milestones": completed_milestones,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
        }
        if include_details:
            data["goals"] = [g.to_dict() for g in self.goals]
            data["milestones"] = [m.to_dict() for m in self.milestones]
            data["notes"] = [n.to_dict() for n in self.notes]
        return data


class LearningGoal(db.Model):
    __tablename__ = "learning_goals"

    id = db.Column(db.Integer, primary_key=True)
    journey_id = db.Column(
        db.Integer,
        db.ForeignKey("learning_journeys.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(200), nullable=False)
    is_achieved = db.Column(db.Boolean, nullable=False, default=False)
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    journey = db.relationship("LearningJourney", back_populates="goals")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "journey_id": self.journey_id,
            "title": self.title,
            "is_achieved": self.is_achieved,
            "sort_order": self.sort_order,
        }


class Milestone(db.Model):
    __tablename__ = "milestones"

    id = db.Column(db.Integer, primary_key=True)
    journey_id = db.Column(
        db.Integer,
        db.ForeignKey("learning_journeys.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    is_completed = db.Column(db.Boolean, nullable=False, default=False)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    evidence_url = db.Column(db.String(512), nullable=True)
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    journey = db.relationship("LearningJourney", back_populates="milestones")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "journey_id": self.journey_id,
            "title": self.title,
            "description": self.description,
            "is_completed": self.is_completed,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "evidence_url": self.evidence_url,
            "sort_order": self.sort_order,
        }


class LearningNote(db.Model):
    __tablename__ = "learning_notes"

    id = db.Column(db.Integer, primary_key=True)
    journey_id = db.Column(
        db.Integer,
        db.ForeignKey("learning_journeys.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    milestone_id = db.Column(
        db.Integer, db.ForeignKey("milestones.id", ondelete="SET NULL"), nullable=True
    )
    content = db.Column(db.Text, nullable=False)
    image_url = db.Column(db.String(512), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    journey = db.relationship("LearningJourney", back_populates="notes")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "journey_id": self.journey_id,
            "milestone_id": self.milestone_id,
            "content": self.content,
            "image_url": self.image_url,
            "created_at": self.created_at.isoformat(),
        }
