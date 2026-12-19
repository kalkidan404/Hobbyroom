from app.extensions import db
from app.models.user import utcnow


class Post(db.Model):
    __tablename__ = "posts"

    id = db.Column(db.Integer, primary_key=True)
    author_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hobby_id = db.Column(
        db.Integer, db.ForeignKey("hobbies.id", ondelete="SET NULL"), nullable=True, index=True
    )
    community_id = db.Column(
        db.Integer, db.ForeignKey("communities.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title = db.Column(db.String(200), nullable=True)
    body = db.Column(db.Text, nullable=False)
    post_type = db.Column(
        db.String(24), nullable=False, default="post"
    )  # post | discussion | progress
    visibility = db.Column(
        db.String(24), nullable=False, default="public"
    )  # public | community | followers | private
    tags = db.Column(db.JSON, nullable=False, default=list)
    is_removed = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    author = db.relationship("User", back_populates="posts")
    hobby = db.relationship("Hobby")
    community = db.relationship("Community")
    media = db.relationship(
        "PostMedia",
        back_populates="post",
        cascade="all, delete-orphan",
        order_by="PostMedia.sort_order",
    )
    comments = db.relationship(
        "Comment", back_populates="post", cascade="all, delete-orphan"
    )
    reactions = db.relationship(
        "Reaction", back_populates="post", cascade="all, delete-orphan"
    )


class PostMedia(db.Model):
    __tablename__ = "post_media"

    id = db.Column(db.Integer, primary_key=True)
    post_id = db.Column(
        db.Integer, db.ForeignKey("posts.id", ondelete="CASCADE"), nullable=False, index=True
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

    post = db.relationship("Post", back_populates="media")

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


class Comment(db.Model):
    __tablename__ = "comments"

    id = db.Column(db.Integer, primary_key=True)
    post_id = db.Column(
        db.Integer, db.ForeignKey("posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_id = db.Column(
        db.Integer, db.ForeignKey("comments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    body = db.Column(db.Text, nullable=False)
    is_removed = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    post = db.relationship("Post", back_populates="comments")
    author = db.relationship("User")
    replies = db.relationship(
        "Comment",
        backref=db.backref("parent", remote_side=[id]),
        cascade="all, delete-orphan",
    )


class Reaction(db.Model):
    __tablename__ = "reactions"

    id = db.Column(db.Integer, primary_key=True)
    post_id = db.Column(
        db.Integer, db.ForeignKey("posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reaction_type = db.Column(db.String(24), nullable=False, default="like")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    post = db.relationship("Post", back_populates="reactions")

    __table_args__ = (
        db.UniqueConstraint("post_id", "user_id", name="uq_post_user_reaction"),
    )
