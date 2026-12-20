import io
from unittest.mock import patch
import pytest
from PIL import Image
from sqlalchemy.exc import IntegrityError
from app import create_app
from app.extensions import db
from app.models import (
    CustomTag,
    HobbyRecord,
    HobbySpace,
    Project,
    RecordMedia,
    RecordTag,
    User,
    UserProfile,
)
from config import Config, TestConfig, validate_production_config
from seed import seed_database


@pytest.fixture
def client():
    app = create_app(TestConfig)
    with app.app_context():
        db.create_all()
        seed_database()
        yield app.test_client()
        db.session.remove()
        db.drop_all()


def auth_headers(client, email, password="Hobbyroom123!"):
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    token = res.get_json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.get_json()["data"]["status"] == "healthy"


def test_register_onboarding_and_auth_protection(client):
    # Unauthenticated /me fails
    assert client.get("/api/v1/auth/me").status_code == 401

    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "newmaker@example.com",
            "username": "newmaker",
            "full_name": "New Maker",
            "password": "StrongPassword1!",
        },
    )
    assert res.status_code == 201
    token = res.get_json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    onb = client.post(
        "/api/v1/auth/onboarding",
        headers=headers,
        json={"hobby_ids": [1], "community_ids": [1], "bio": "Learning watercolor!"},
    )
    assert onb.status_code == 200
    assert onb.get_json()["data"]["onboarding_completed"] is True


def test_community_join_leave_and_posts(client):
    headers = auth_headers(client, "maya@hobbyroom.app")

    join_res = client.post("/api/v1/communities/slow-kitchen/join", headers=headers)
    assert join_res.status_code == 200
    assert join_res.get_json()["data"]["is_member"] is True

    leave_res = client.delete("/api/v1/communities/slow-kitchen/join", headers=headers)
    assert leave_res.status_code == 200
    assert leave_res.get_json()["data"]["is_member"] is False

    # Create post
    post_res = client.post(
        "/api/v1/posts",
        headers=headers,
        json={"body": "Fresh gouache study on cotton paper.", "hobby_id": 1, "tags": ["gouache"]},
    )
    assert post_res.status_code == 201
    post_id = post_res.get_json()["data"]["id"]

    # Like & comment by another user
    julian_headers = auth_headers(client, "julian@hobbyroom.app")
    like_res = client.post(f"/api/v1/posts/{post_id}/like", headers=julian_headers)
    assert like_res.status_code == 200
    assert like_res.get_json()["data"]["like_count"] == 1

    comm_res = client.post(
        f"/api/v1/posts/{post_id}/comments",
        headers=julian_headers,
        json={"body": "Love the texture!"},
    )
    assert comm_res.status_code == 201


def test_media_upload_validation(client):
    headers = auth_headers(client, "maya@hobbyroom.app")
    # Invalid extension
    bad = client.post(
        "/api/v1/media/upload",
        headers=headers,
        data={"file": (io.BytesIO(b"hello"), "script.exe")},
        content_type="multipart/form-data",
    )
    assert bad.status_code == 400

    # Valid PNG generated via Pillow
    buf = io.BytesIO()
    Image.new("RGB", (16, 16), color=(240, 217, 228)).save(buf, format="PNG")
    buf.seek(0)
    good = client.post(
        "/api/v1/media/upload",
        headers=headers,
        data={"file": (buf, "sketch.png")},
        content_type="multipart/form-data",
    )
    assert good.status_code == 201
    assert good.get_json()["data"]["media_type"] == "image"
    assert good.get_json()["data"]["width"] == 16
    assert good.get_json()["data"]["height"] == 16


def test_learning_journey_progress_and_privacy(client):
    maya_headers = auth_headers(client, "maya@hobbyroom.app")
    julian_headers = auth_headers(client, "julian@hobbyroom.app")

    res = client.post(
        "/api/v1/journeys",
        headers=maya_headers,
        json={
            "title": "Private Pottery Practice",
            "hobby_id": 2,
            "visibility": "private",
            "milestones": [{"title": "Center clay"}, {"title": "Pull a cylinder"}],
        },
    )
    assert res.status_code == 201
    j_id = res.get_json()["data"]["id"]
    milestones = res.get_json()["data"]["milestones"]
    assert res.get_json()["data"]["progress_percent"] == 0

    # Private journey cannot be accessed by another user
    assert client.get(f"/api/v1/journeys/{j_id}", headers=julian_headers).status_code == 403

    # Complete first milestone -> 50%
    m1 = client.put(
        f"/api/v1/journeys/{j_id}/milestones/{milestones[0]['id']}",
        headers=maya_headers,
        json={"is_completed": True},
    )
    assert m1.status_code == 200
    assert m1.get_json()["data"]["progress_percent"] == 50

    # Complete second milestone -> 100% and auto-completed status
    m2 = client.put(
        f"/api/v1/journeys/{j_id}/milestones/{milestones[1]['id']}",
        headers=maya_headers,
        json={"is_completed": True},
    )
    assert m2.status_code == 200
    assert m2.get_json()["data"]["progress_percent"] == 100
    assert m2.get_json()["data"]["status"] == "completed"


def test_messaging_authorization_and_admin_moderation(client):
    maya_headers = auth_headers(client, "maya@hobbyroom.app")
    elena_headers = auth_headers(client, "elena@hobbyroom.app")
    admin_headers = auth_headers(client, "admin@hobbyroom.app")

    # Maya & Julian have seeded conversation id=1; Elena must get 403
    assert (
        client.get("/api/v1/inbox/conversations/1/messages", headers=elena_headers).status_code
        == 403
    )
    assert (
        client.get("/api/v1/inbox/conversations/1/messages", headers=maya_headers).status_code
        == 200
    )

    # Regular user blocked from admin stats
    assert client.get("/api/v1/admin/stats", headers=maya_headers).status_code == 403
    assert client.get("/api/v1/admin/stats", headers=admin_headers).status_code == 200

    # Report and resolve
    rep = client.post(
        "/api/v1/reports",
        headers=maya_headers,
        json={"target_type": "post", "target_id": 2, "reason": "Spam or misleading content"},
    )
    assert rep.status_code == 201
    rep_id = rep.get_json()["data"]["id"]

    res = client.patch(
        f"/api/v1/admin/reports/{rep_id}",
        headers=admin_headers,
        json={"action": "resolve", "resolution_note": "Reviewed", "remove_content": True},
    )
    assert res.status_code == 200
    assert res.get_json()["data"]["status"] == "resolved"


def test_custom_hobby_spaces_records_projects_and_multilevel_privacy(client):
    maya_headers = auth_headers(client, "maya@hobbyroom.app")
    julian_headers = auth_headers(client, "julian@hobbyroom.app")

    # 1. Create a completely custom Hobby Space (no admin approval needed)
    space_res = client.post(
        "/api/v1/spaces",
        headers=maya_headers,
        json={
            "name": "Japanese Bookbinding",
            "description": "Stab bindings and linen thread experiments.",
            "visibility": "private",
            "tags": ["paper", "thread"],
        },
    )
    assert space_res.status_code == 201
    priv_space_id = space_res.get_json()["data"]["id"]

    # 2. Private Hobby Space is blocked (403) for Julian
    assert client.get(f"/api/v1/spaces/{priv_space_id}", headers=julian_headers).status_code == 403

    # 3. Public profile of Maya must NOT include private spaces
    prof_res = client.get("/api/v1/users/mayamakes", headers=julian_headers)
    assert prof_res.status_code == 200
    space_names = [s["name"] for s in prof_res.get_json()["data"]["spaces"]]
    assert "Watercolour Painting" in space_names
    assert "Japanese Bookbinding" not in space_names
    assert "Building Mechanical Keyboards" not in space_names

    # 4. Create an optional Project and Record in the private space
    proj_res = client.post(
        "/api/v1/projects",
        headers=maya_headers,
        json={
            "hobby_space_id": priv_space_id,
            "title": "Pocket Field Journal",
            "visibility": "private",
        },
    )
    assert proj_res.status_code == 201
    proj_id = proj_res.get_json()["data"]["id"]
    assert client.get(f"/api/v1/projects/{proj_id}", headers=julian_headers).status_code == 403

    rec_res = client.post(
        "/api/v1/records",
        headers=maya_headers,
        json={
            "hobby_space_id": priv_space_id,
            "project_id": proj_id,
            "title": "First 4-hole binding",
            "notes": "Waxed linen thread held tight.",
            "tags": ["linen", "binding"],
            "visibility": "private",
        },
    )
    assert rec_res.status_code == 201
    priv_rec_id = rec_res.get_json()["data"]["id"]
    assert client.get(f"/api/v1/records/{priv_rec_id}", headers=julian_headers).status_code == 403

    # 5. Public record in Maya's public space (Watercolour Painting, id=1) is discoverable & interactive
    pub_rec = client.post(
        "/api/v1/records",
        headers=maya_headers,
        json={
            "hobby_space_id": 1,
            "title": "Morning cedar wash",
            "notes": "Used ultramarine + burnt umber.",
            "tags": ["cedar", "wash"],
            "visibility": "public",
        },
    )
    assert pub_rec.status_code == 201
    pub_rec_id = pub_rec.get_json()["data"]["id"]

    assert client.get(f"/api/v1/records/{pub_rec_id}", headers=julian_headers).status_code == 200
    assert client.post(f"/api/v1/records/{pub_rec_id}/like", headers=julian_headers).status_code == 200
    assert (
        client.post(
            f"/api/v1/records/{pub_rec_id}/comments",
            headers=julian_headers,
            json={"body": "Great colour harmony!"},
        ).status_code
        == 201
    )
    assert client.post(f"/api/v1/saved/records/{pub_rec_id}", headers=julian_headers).status_code == 200
    saved_res = client.get("/api/v1/saved?tab=records", headers=julian_headers)
    assert saved_res.status_code == 200
    assert any(r["id"] == pub_rec_id for r in saved_res.get_json()["data"])


def test_database_integrity_cascades_and_rollback(client):
    # Create isolated user with space, project, record, media, and custom tag
    u = User(email="dbtest@hobbyroom.app", username="dbtest", role="user")
    u.set_password("StrongPass123!")
    db.session.add(u)
    db.session.flush()
    db.session.add(UserProfile(user_id=u.id, full_name="DB Test User"))

    space = HobbySpace(user_id=u.id, name="Woodcarving", slug="woodcarving", visibility="private")
    db.session.add(space)
    db.session.flush()

    proj = Project(hobby_space_id=space.id, user_id=u.id, title="Carved Spoon", visibility="private")
    db.session.add(proj)
    db.session.flush()

    rec = HobbyRecord(
        hobby_space_id=space.id,
        project_id=proj.id,
        user_id=u.id,
        title="Roughing the bowl",
        notes="Used basswood.",
        visibility="private",
    )
    db.session.add(rec)
    db.session.flush()

    db.session.add(
        RecordMedia(
            record_id=rec.id,
            media_type="image",
            url="/uploads/test.png",
            mime_type="image/png",
            file_size=123,
        )
    )
    tag = CustomTag(user_id=u.id, name="basswood", slug="basswood")
    db.session.add(tag)
    db.session.flush()
    db.session.add(RecordTag(record_id=rec.id, tag_id=tag.id))
    db.session.commit()

    rec_id = rec.id
    space_id = space.id
    proj_id = proj.id
    user_id = u.id

    # 1. Deleting project sets record.project_id = NULL without deleting record
    db.session.delete(proj)
    db.session.commit()
    db.session.expire_all()
    kept_rec = db.session.get(HobbyRecord, rec_id)
    assert kept_rec is not None
    assert kept_rec.project_id is None

    # 2. Foreign key enforcement & transaction rollback
    bad_rec = HobbyRecord(
        hobby_space_id=999999,
        user_id=user_id,
        title="Orphan",
        notes="Should fail FK",
    )
    db.session.add(bad_rec)
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()

    # Prior space still intact after rollback
    assert db.session.get(HobbySpace, space_id) is not None

    # 3. Unique constraint enforcement on User.email
    dup = User(email="dbtest@hobbyroom.app", username="dbtest2", role="user")
    dup.set_password("StrongPass123!")
    db.session.add(dup)
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()

    # 4. Deleting User cascades cleanly to HobbySpace, HobbyRecord, RecordMedia, CustomTag
    target_user = db.session.get(User, user_id)
    db.session.delete(target_user)
    db.session.commit()
    assert db.session.get(HobbySpace, space_id) is None
    assert db.session.get(HobbyRecord, rec_id) is None
    assert RecordMedia.query.filter_by(record_id=rec_id).count() == 0
    assert CustomTag.query.filter_by(user_id=user_id).count() == 0


def test_cloudinary_upload_mocked_ownership_and_cleanup(client):
    maya_headers = auth_headers(client, "maya@hobbyroom.app")

    # 1. Unauthorized upload rejected
    assert client.post("/api/v1/media/upload").status_code == 401

    # 2. Non-moderator cannot upload to communities folder
    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, format="PNG")
    buf.seek(0)
    comm_deny = client.post(
        "/api/v1/media/upload",
        headers=maya_headers,
        data={"file": (buf, "banner.png"), "folder": "communities"},
        content_type="multipart/form-data",
    )
    assert comm_deny.status_code == 403

    # 3. Corrupted image rejected
    corrupt = client.post(
        "/api/v1/media/upload",
        headers=maya_headers,
        data={"file": (io.BytesIO(b"not-a-real-png"), "bad.png")},
        content_type="multipart/form-data",
    )
    assert corrupt.status_code == 400

    # 4. Oversized image (>10 MB) rejected
    big_buf = io.BytesIO(b"\x89PNG\r\n\x1a\n" + (b"0" * (10 * 1024 * 1024 + 100)))
    oversized = client.post(
        "/api/v1/media/upload",
        headers=maya_headers,
        data={"file": (big_buf, "huge.png")},
        content_type="multipart/form-data",
    )
    assert oversized.status_code == 400

    # 5. Mocked Cloudinary upload (image + video) and deletion cleanup
    app = client.application
    app.config["STORAGE_PROVIDER"] = "cloudinary"
    app.config["CLOUDINARY_CLOUD_NAME"] = "demo-cloud"
    app.config["CLOUDINARY_API_KEY"] = "demo-key"
    app.config["CLOUDINARY_API_SECRET"] = "super-secret-value"
    app.config["CLOUDINARY_BASE_FOLDER"] = "hobbyroom/dev"

    try:
        img_buf = io.BytesIO()
        Image.new("RGB", (32, 24)).save(img_buf, format="PNG")
        img_buf.seek(0)

        with patch("app.services.storage.cloudinary.uploader.upload") as mock_upload:
            mock_upload.return_value = {
                "public_id": "hobbyroom/dev/records/abc123",
                "secure_url": "https://res.cloudinary.com/demo-cloud/image/upload/v1/hobbyroom/dev/records/abc123.png",
                "format": "png",
                "bytes": 512,
                "width": 32,
                "height": 24,
            }
            res = client.post(
                "/api/v1/media/upload",
                headers=maya_headers,
                data={"file": (img_buf, "leaf.png"), "folder": "records"},
                content_type="multipart/form-data",
            )
            assert res.status_code == 201
            media_meta = res.get_json()["data"]
            assert media_meta["provider"] == "cloudinary"
            assert media_meta["url"].startswith("https://")
            assert media_meta["public_id"] == "hobbyroom/dev/records/abc123"

        # Video upload via mocked Cloudinary
        with patch("app.services.storage.cloudinary.uploader.upload") as mock_vid:
            mock_vid.return_value = {
                "public_id": "hobbyroom/dev/records/vid123",
                "secure_url": "https://res.cloudinary.com/demo-cloud/video/upload/v1/hobbyroom/dev/records/vid123.mp4",
                "format": "mp4",
                "bytes": 2048,
                "duration": 12.5,
            }
            vid_res = client.post(
                "/api/v1/media/upload",
                headers=maya_headers,
                data={"file": (io.BytesIO(b"ftypmp42"), "clip.mp4"), "folder": "records"},
                content_type="multipart/form-data",
            )
            assert vid_res.status_code == 201
            assert vid_res.get_json()["data"]["duration"] == 12.5

        # Cloudinary upload failure returns 502 without leaking secret
        img_buf2 = io.BytesIO()
        Image.new("RGB", (10, 10)).save(img_buf2, format="PNG")
        img_buf2.seek(0)
        with patch(
            "app.services.storage.cloudinary.uploader.upload",
            side_effect=RuntimeError("Network error"),
        ):
            fail_res = client.post(
                "/api/v1/media/upload",
                headers=maya_headers,
                data={"file": (img_buf2, "fail.png")},
                content_type="multipart/form-data",
            )
            assert fail_res.status_code == 502
            assert "super-secret-value" not in fail_res.get_data(as_text=True)

        # Attach to record, then delete record and verify cloudinary.uploader.destroy called
        rec_res = client.post(
            "/api/v1/records",
            headers=maya_headers,
            json={
                "hobby_space_id": 1,
                "title": "Cloudinary Study",
                "notes": "Testing cloud media metadata.",
                "visibility": "private",
                "media": [media_meta],
            },
        )
        assert rec_res.status_code == 201
        rec_id = rec_res.get_json()["data"]["id"]

        with patch("app.services.storage.cloudinary.uploader.destroy") as mock_destroy:
            del_res = client.delete(f"/api/v1/records/{rec_id}", headers=maya_headers)
            assert del_res.status_code == 200
            mock_destroy.assert_called_once_with(
                "hobbyroom/dev/records/abc123", resource_type="image"
            )
    finally:
        app.config["STORAGE_PROVIDER"] = "local"


def test_production_config_guard_and_security_headers(client):
    health = client.get("/api/v1/health")
    assert health.headers.get("X-Content-Type-Options") == "nosniff"
    assert health.headers.get("X-Frame-Options") == "DENY"
    assert health.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"

    class FakeApp:
        config = {
            "TESTING": False,
            "FLASK_ENV": "production",
            "SECRET_KEY": Config._DEV_SECRET,
            "JWT_SECRET_KEY": "short",
            "SQLALCHEMY_DATABASE_URI": "sqlite:///local.db",
        }

    with pytest.raises(RuntimeError):
        validate_production_config(FakeApp())


def test_production_cors_preflight_and_get():
    class CorsTestConfig(TestConfig):
        CORS_ORIGINS = [
            o.strip().rstrip("/")
            for o in "https://hobbyroom.vercel.app/ , http://localhost:5173".split(",")
            if o.strip().rstrip("/")
        ]

    cors_app = create_app(CorsTestConfig)
    with cors_app.app_context():
        db.create_all()
        seed_database()
        cors_client = cors_app.test_client()

        # 1. Preflight OPTIONS /api/v1/auth/register
        opt = cors_client.options(
            "/api/v1/auth/register",
            headers={
                "Origin": "https://hobbyroom.vercel.app",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type, Authorization",
            },
        )
        assert opt.status_code in (200, 204)
        assert opt.headers.get("Access-Control-Allow-Origin") == "https://hobbyroom.vercel.app"
        assert opt.headers.get("Access-Control-Allow-Credentials") == "true"

        # 2. GET /api/v1/communities?per_page=3
        get_res = cors_client.get(
            "/api/v1/communities?per_page=3",
            headers={"Origin": "https://hobbyroom.vercel.app"},
        )
        assert get_res.status_code == 200
        assert get_res.headers.get("Access-Control-Allow-Origin") == "https://hobbyroom.vercel.app"

        # 3. Disallowed origin does not receive Access-Control-Allow-Origin
        bad_res = cors_client.get(
            "/api/v1/communities?per_page=3",
            headers={"Origin": "https://evil.example.com"},
        )
        assert bad_res.headers.get("Access-Control-Allow-Origin") is None

        db.session.remove()
        db.drop_all()


def test_internal_error_logs_safely_and_rolls_back(client, caplog):
    from unittest.mock import patch

    with patch(
        "app.routes.hobbies.Hobby.query"
    ) as mock_query:
        mock_query.order_by.side_effect = RuntimeError(
            "connection failed for postgresql://user:topsecret@host/db"
        )
        res = client.get("/api/v1/hobbies")
        assert res.status_code == 500
        body = res.get_json()
        assert body["error"]["code"] == "INTERNAL_ERROR"
        assert "topsecret" not in res.get_data(as_text=True)

    assert "topsecret" not in caplog.text
    assert "Unhandled server error" in caplog.text
