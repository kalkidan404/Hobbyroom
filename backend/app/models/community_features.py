from app.extensions import db
from app.models.user import utcnow


class Challenge(db.Model):
    __tablename__ = "challenges"

    id = db.Column(db.Integer, primary_key=True)
    hobby_id = db.Column(
        db.Integer, db.ForeignKey("hobbies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    community_id = db.Column(
        db.Integer, db.ForeignKey("communities.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_by = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    title = db.Column(db.String(180), nullable=False)
    slug = db.Column(db.String(180), unique=True, nullable=False, index=True)
    description = db.Column(db.Text, nullable=False, default="")
    cover_url = db.Column(db.String(512), nullable=True)
    how_it_works = db.Column(db.JSON, nullable=False, default=list)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    is_featured = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    hobby = db.relationship("Hobby")
    community = db.relationship("Community")
    participants = db.relationship(
        "ChallengeParticipant", back_populates="challenge", cascade="all, delete-orphan"
    )
    submissions = db.relationship(
        "ChallengeSubmission",
        back_populates="challenge",
        cascade="all, delete-orphan",
        order_by="ChallengeSubmission.created_at.desc()",
    )


class ChallengeParticipant(db.Model):
    __tablename__ = "challenge_participants"

    id = db.Column(db.Integer, primary_key=True)
    challenge_id = db.Column(
        db.Integer, db.ForeignKey("challenges.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status = db.Column(
        db.String(20), nullable=False, default="joined"
    )  # joined | completed
    joined_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)

    challenge = db.relationship("Challenge", back_populates="participants")
    user = db.relationship("User")

    __table_args__ = (
        db.UniqueConstraint("challenge_id", "user_id", name="uq_challenge_participant"),
    )


class ChallengeSubmission(db.Model):
    __tablename__ = "challenge_submissions"

    id = db.Column(db.Integer, primary_key=True)
    challenge_id = db.Column(
        db.Integer, db.ForeignKey("challenges.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    notes = db.Column(db.Text, nullable=False)
    media_url = db.Column(db.String(512), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    challenge = db.relationship("Challenge", back_populates="submissions")
    user = db.relationship("User")


class Resource(db.Model):
    __tablename__ = "resources"

    id = db.Column(db.Integer, primary_key=True)
    author_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hobby_id = db.Column(
        db.Integer, db.ForeignKey("hobbies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    community_id = db.Column(
        db.Integer, db.ForeignKey("communities.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    resource_type = db.Column(
        db.String(32), nullable=False, default="article"
    )  # article | tutorial | book | video | guide
    external_url = db.Column(db.String(512), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    author = db.relationship("User")
    hobby = db.relationship("Hobby")
    community = db.relationship("Community")
