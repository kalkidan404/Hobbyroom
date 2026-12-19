from datetime import datetime, timezone
from werkzeug.security import check_password_hash, generate_password_hash
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    username = db.Column(db.String(64), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(
        db.String(20), nullable=False, default="user"
    )  # user | moderator | admin
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    is_suspended = db.Column(db.Boolean, nullable=False, default=False)
    onboarding_completed = db.Column(db.Boolean, nullable=False, default=False)
    reset_token = db.Column(db.String(128), nullable=True)
    reset_token_expires_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    profile = db.relationship(
        "UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan", passive_deletes=True
    )
    user_hobbies = db.relationship(
        "UserHobby", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    posts = db.relationship(
        "Post", back_populates="author", cascade="all, delete-orphan", passive_deletes=True
    )
    journeys = db.relationship(
        "LearningJourney", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    hobby_spaces = db.relationship(
        "HobbySpace", back_populates="owner", cascade="all, delete-orphan", passive_deletes=True
    )
    projects = db.relationship(
        "Project", back_populates="owner", cascade="all, delete-orphan", passive_deletes=True
    )
    hobby_records = db.relationship(
        "HobbyRecord", back_populates="owner", cascade="all, delete-orphan", passive_deletes=True
    )
    custom_tags = db.relationship(
        "CustomTag", cascade="all, delete-orphan", passive_deletes=True
    )
    saved_records = db.relationship(
        "SavedRecord", cascade="all, delete-orphan", passive_deletes=True
    )
    notifications_received = db.relationship(
        "Notification",
        foreign_keys="Notification.recipient_id",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_summary(self) -> dict:
        profile = self.profile
        return {
            "id": self.id,
            "username": self.username,
            "role": self.role,
            "full_name": profile.full_name if profile else self.username,
            "bio": profile.bio if profile else "",
            "location": profile.location if profile else "",
            "avatar_url": profile.avatar_url if profile else None,
            "cover_url": profile.cover_url if profile else None,
            "created_at": self.created_at.isoformat(),
        }


class UserProfile(db.Model):
    __tablename__ = "user_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    full_name = db.Column(db.String(120), nullable=False)
    bio = db.Column(db.Text, nullable=False, default="")
    location = db.Column(db.String(120), nullable=False, default="")
    avatar_url = db.Column(db.String(512), nullable=True)
    cover_url = db.Column(db.String(512), nullable=True)
    profile_visibility = db.Column(
        db.String(20), nullable=False, default="public"
    )  # public | followers | private
    allow_messages_from = db.Column(
        db.String(20), nullable=False, default="everyone"
    )  # everyone | following | none
    notify_likes = db.Column(db.Boolean, nullable=False, default=True)
    notify_comments = db.Column(db.Boolean, nullable=False, default=True)
    notify_followers = db.Column(db.Boolean, nullable=False, default=True)
    notify_messages = db.Column(db.Boolean, nullable=False, default=True)
    notify_challenges = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user = db.relationship("User", back_populates="profile")


class Follow(db.Model):
    __tablename__ = "follows"

    id = db.Column(db.Integer, primary_key=True)
    follower_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    following_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        db.UniqueConstraint("follower_id", "following_id", name="uq_follow_pair"),
    )


class BlockedUser(db.Model):
    __tablename__ = "blocked_users"

    id = db.Column(db.Integer, primary_key=True)
    blocker_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    blocked_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        db.UniqueConstraint("blocker_id", "blocked_id", name="uq_block_pair"),
    )
