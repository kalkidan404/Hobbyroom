from app.extensions import db
from app.models.user import utcnow


class Category(db.Model):
    __tablename__ = "categories"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), unique=True, nullable=False)
    slug = db.Column(db.String(100), unique=True, nullable=False, index=True)
    description = db.Column(db.Text, nullable=False, default="")
    icon = db.Column(db.String(64), nullable=False, default="sparkles")
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    hobbies = db.relationship(
        "Hobby", back_populates="category", cascade="all, delete-orphan"
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "icon": self.icon,
            "sort_order": self.sort_order,
            "hobby_count": len(self.hobbies),
        }


class Hobby(db.Model):
    __tablename__ = "hobbies"

    id = db.Column(db.Integer, primary_key=True)
    category_id = db.Column(
        db.Integer, db.ForeignKey("categories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = db.Column(db.String(100), nullable=False)
    slug = db.Column(db.String(100), unique=True, nullable=False, index=True)
    description = db.Column(db.Text, nullable=False, default="")
    cover_url = db.Column(db.String(512), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    category = db.relationship("Category", back_populates="hobbies")
    communities = db.relationship(
        "Community", back_populates="hobby", cascade="all, delete-orphan"
    )

    def to_dict(self) -> dict:
        explorer_count = UserHobby.query.filter_by(hobby_id=self.id).count()
        return {
            "id": self.id,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else None,
            "category_slug": self.category.slug if self.category else None,
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "cover_url": self.cover_url,
            "community_count": len(self.communities),
            "explorer_count": explorer_count,
        }


class UserHobby(db.Model):
    __tablename__ = "user_hobbies"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hobby_id = db.Column(
        db.Integer, db.ForeignKey("hobbies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    user = db.relationship("User", back_populates="user_hobbies")
    hobby = db.relationship("Hobby")

    __table_args__ = (
        db.UniqueConstraint("user_id", "hobby_id", name="uq_user_hobby"),
    )


class Community(db.Model):
    __tablename__ = "communities"

    id = db.Column(db.Integer, primary_key=True)
    hobby_id = db.Column(
        db.Integer, db.ForeignKey("hobbies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = db.Column(db.String(120), nullable=False)
    slug = db.Column(db.String(120), unique=True, nullable=False, index=True)
    description = db.Column(db.Text, nullable=False, default="")
    cover_url = db.Column(db.String(512), nullable=True)
    rules = db.Column(db.Text, nullable=False, default="")
    is_featured = db.Column(db.Boolean, nullable=False, default=False)
    created_by = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    hobby = db.relationship("Hobby", back_populates="communities")
    members = db.relationship(
        "CommunityMember", back_populates="community", cascade="all, delete-orphan"
    )
    moderators = db.relationship(
        "CommunityModerator", back_populates="community", cascade="all, delete-orphan"
    )

    def to_dict(self, current_user_id: int | None = None) -> dict:
        is_member = False
        if current_user_id is not None:
            is_member = any(m.user_id == current_user_id for m in self.members)
        return {
            "id": self.id,
            "hobby_id": self.hobby_id,
            "hobby_name": self.hobby.name if self.hobby else None,
            "hobby_slug": self.hobby.slug if self.hobby else None,
            "category_name": (
                self.hobby.category.name if self.hobby and self.hobby.category else None
            ),
            "category_slug": (
                self.hobby.category.slug if self.hobby and self.hobby.category else None
            ),
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "cover_url": self.cover_url,
            "rules": self.rules,
            "is_featured": self.is_featured,
            "member_count": len(self.members),
            "is_member": is_member,
            "created_at": self.created_at.isoformat(),
        }


class CommunityMember(db.Model):
    __tablename__ = "community_members"

    id = db.Column(db.Integer, primary_key=True)
    community_id = db.Column(
        db.Integer, db.ForeignKey("communities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    joined_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    community = db.relationship("Community", back_populates="members")
    user = db.relationship("User")

    __table_args__ = (
        db.UniqueConstraint("community_id", "user_id", name="uq_community_member"),
    )


class CommunityModerator(db.Model):
    __tablename__ = "community_moderators"

    id = db.Column(db.Integer, primary_key=True)
    community_id = db.Column(
        db.Integer, db.ForeignKey("communities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    assigned_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    community = db.relationship("Community", back_populates="moderators")
    user = db.relationship("User")

    __table_args__ = (
        db.UniqueConstraint("community_id", "user_id", name="uq_community_moderator"),
    )
