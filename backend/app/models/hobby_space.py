from datetime import date
from app.extensions import db
from app.models.user import utcnow


class HobbySpace(db.Model):
    __tablename__ = "hobby_spaces"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = db.Column(db.String(120), nullable=False)
    slug = db.Column(db.String(140), nullable=False, index=True)
    description = db.Column(db.Text, nullable=False, default="")
    cover_url = db.Column(db.String(512), nullable=True)
    icon = db.Column(db.String(64), nullable=False, default="sparkles")
    started_at = db.Column(db.Date, nullable=False, default=date.today)
    visibility = db.Column(
        db.String(20), nullable=False, default="private", index=True
    )  # private | public
    tags = db.Column(db.JSON, nullable=False, default=list)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    owner = db.relationship("User", back_populates="hobby_spaces")
    projects = db.relationship(
        "Project",
        back_populates="hobby_space",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Project.updated_at.desc()",
    )
    records = db.relationship(
        "HobbyRecord",
        back_populates="hobby_space",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="HobbyRecord.activity_date.desc(), HobbyRecord.created_at.desc()",
    )

    def to_dict(self, current_user_id: int | None = None) -> dict:
        is_owner = current_user_id is not None and current_user_id == self.user_id
        visible_records = [
            r
            for r in self.records
            if not r.is_removed and (is_owner or r.visibility == "public")
        ]
        visible_projects = [
            p for p in self.projects if is_owner or p.visibility == "public"
        ]
        return {
            "id": self.id,
            "user_id": self.user_id,
            "owner": self.owner.to_summary() if self.owner else None,
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "cover_url": self.cover_url,
            "icon": self.icon,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "visibility": self.visibility,
            "tags": self.tags or [],
            "record_count": len(visible_records),
            "project_count": len(visible_projects),
            "is_owner": is_owner,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
        }


class Project(db.Model):
    __tablename__ = "projects"

    id = db.Column(db.Integer, primary_key=True)
    hobby_space_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_spaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    cover_url = db.Column(db.String(512), nullable=True)
    status = db.Column(
        db.String(20), nullable=False, default="active"
    )  # active | completed | paused
    visibility = db.Column(
        db.String(20), nullable=False, default="private", index=True
    )  # private | public
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    hobby_space = db.relationship("HobbySpace", back_populates="projects")
    owner = db.relationship("User", back_populates="projects")
    records = db.relationship(
        "HobbyRecord",
        back_populates="project",
        order_by="HobbyRecord.activity_date.desc(), HobbyRecord.created_at.desc()",
    )

    def to_dict(self, current_user_id: int | None = None) -> dict:
        is_owner = current_user_id is not None and current_user_id == self.user_id
        visible_records = [
            r
            for r in self.records
            if not r.is_removed and (is_owner or r.visibility == "public")
        ]
        return {
            "id": self.id,
            "hobby_space_id": self.hobby_space_id,
            "hobby_space_name": self.hobby_space.name if self.hobby_space else None,
            "user_id": self.user_id,
            "owner": self.owner.to_summary() if self.owner else None,
            "title": self.title,
            "description": self.description,
            "cover_url": self.cover_url,
            "status": self.status,
            "visibility": self.visibility,
            "record_count": len(visible_records),
            "is_owner": is_owner,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
        }


class CustomTag(db.Model):
    __tablename__ = "custom_tags"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = db.Column(db.String(64), nullable=False)
    slug = db.Column(db.String(64), nullable=False, index=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (db.UniqueConstraint("user_id", "slug", name="uq_user_custom_tag"),)


class RecordTag(db.Model):
    __tablename__ = "record_tags"

    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tag_id = db.Column(
        db.Integer,
        db.ForeignKey("custom_tags.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    tag = db.relationship("CustomTag")

    __table_args__ = (
        db.UniqueConstraint("record_id", "tag_id", name="uq_record_tag_pair"),
    )


class HobbyRecord(db.Model):
    __tablename__ = "hobby_records"

    id = db.Column(db.Integer, primary_key=True)
    hobby_space_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_spaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("projects.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = db.Column(db.String(200), nullable=False, default="")
    notes = db.Column(db.Text, nullable=False, default="")
    record_type = db.Column(db.String(40), nullable=True)
    external_link = db.Column(db.String(512), nullable=True)
    activity_date = db.Column(db.Date, nullable=False, default=date.today, index=True)
    visibility = db.Column(
        db.String(20), nullable=False, default="private", index=True
    )  # private | public
    is_removed = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    hobby_space = db.relationship("HobbySpace", back_populates="records")
    project = db.relationship("Project", back_populates="records")
    owner = db.relationship("User", back_populates="hobby_records")
    media = db.relationship(
        "RecordMedia",
        back_populates="record",
        cascade="all, delete-orphan",
        order_by="RecordMedia.sort_order",
    )
    record_tags = db.relationship(
        "RecordTag", cascade="all, delete-orphan"
    )
    likes = db.relationship(
        "RecordLike", back_populates="record", cascade="all, delete-orphan"
    )
    comments = db.relationship(
        "RecordComment", back_populates="record", cascade="all, delete-orphan"
    )


class RecordMedia(db.Model):
    __tablename__ = "record_media"

    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider = db.Column(db.String(24), nullable=False, default="local")
    public_id = db.Column(db.String(255), nullable=True, index=True)
    media_type = db.Column(db.String(16), nullable=False)  # image | video
    url = db.Column(db.String(512), nullable=False)
    mime_type = db.Column(db.String(128), nullable=False)
    format = db.Column(db.String(32), nullable=True)
    file_size = db.Column(db.Integer, nullable=False, default=0)
    width = db.Column(db.Integer, nullable=True)
    height = db.Column(db.Integer, nullable=True)
    duration = db.Column(db.Float, nullable=True)
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    record = db.relationship("HobbyRecord", back_populates="media")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "provider": self.provider,
            "public_id": self.public_id,
            "media_type": self.media_type,
            "url": self.url,
            "mime_type": self.mime_type,
            "format": self.format,
            "file_size": self.file_size,
            "width": self.width,
            "height": self.height,
            "duration": self.duration,
            "sort_order": self.sort_order,
        }


class RecordLike(db.Model):
    __tablename__ = "record_likes"

    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    record = db.relationship("HobbyRecord", back_populates="likes")

    __table_args__ = (
        db.UniqueConstraint("record_id", "user_id", name="uq_record_like_user"),
    )


class RecordComment(db.Model):
    __tablename__ = "record_comments"

    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_id = db.Column(
        db.Integer,
        db.ForeignKey("record_comments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    body = db.Column(db.Text, nullable=False)
    is_removed = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    record = db.relationship("HobbyRecord", back_populates="comments")
    author = db.relationship("User")
    replies = db.relationship(
        "RecordComment",
        backref=db.backref("parent", remote_side=[id]),
        cascade="all, delete-orphan",
    )


class SavedRecord(db.Model):
    __tablename__ = "saved_records"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    record_id = db.Column(
        db.Integer,
        db.ForeignKey("hobby_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        db.UniqueConstraint("user_id", "record_id", name="uq_saved_record"),
    )
