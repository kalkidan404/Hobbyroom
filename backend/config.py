import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = os.path.abspath(os.path.dirname(__file__))


def normalize_database_url(raw_url: str) -> str:
    """Normalize postgres:// and postgresql:// URLs to use psycopg3 driver."""
    if raw_url.startswith("postgres://"):
        return "postgresql+psycopg://" + raw_url[len("postgres://") :]
    if raw_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + raw_url[len("postgresql://") :]
    return raw_url


def build_engine_options(db_uri: str) -> dict:
    """Configure SQLAlchemy engine options appropriate for Neon PostgreSQL vs SQLite."""
    if db_uri.startswith("sqlite"):
        return {}
    options: dict = {
        "pool_pre_ping": True,
        "pool_recycle": 300,
        "pool_size": int(os.getenv("DB_POOL_SIZE", 5)),
        "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", 10)),
    }
    sslmode = os.getenv("DB_SSLMODE")
    if sslmode and "sslmode=" not in db_uri:
        options["connect_args"] = {"sslmode": sslmode}
    return options


class Config:
    FLASK_ENV = os.getenv("FLASK_ENV", "development").lower()
    DEBUG = FLASK_ENV != "production"
    TESTING = False
    PROPAGATE_EXCEPTIONS = False

    _DEV_SECRET = "hobbyroom-dev-secret-key-change-in-prod-32b"
    _DEV_JWT_SECRET = "hobbyroom-dev-jwt-secret-key-change-in-prod-32b"

    SECRET_KEY = os.getenv("SECRET_KEY", _DEV_SECRET)
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", _DEV_JWT_SECRET)
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=12)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=30)

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = FLASK_ENV == "production"

    _default_sqlite = f"sqlite:///{os.path.join(BASE_DIR, 'instance', 'hobbyroom.db')}"
    SQLALCHEMY_DATABASE_URI = normalize_database_url(
        os.getenv("DATABASE_URL", _default_sqlite)
    )
    _raw_direct_url = os.getenv("DIRECT_DATABASE_URL")
    DIRECT_DATABASE_URI = (
        normalize_database_url(_raw_direct_url)
        if _raw_direct_url
        else SQLALCHEMY_DATABASE_URI
    )
    SQLALCHEMY_ENGINE_OPTIONS = build_engine_options(SQLALCHEMY_DATABASE_URI)
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    CORS_ORIGINS = [
        origin.strip().rstrip("/")
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip().rstrip("/")
    ]

    UPLOAD_FOLDER = os.path.join(BASE_DIR, os.getenv("UPLOAD_FOLDER", "uploads"))
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", 25 * 1024 * 1024))
    ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
    ALLOWED_VIDEO_EXTENSIONS = {"mp4", "webm", "mov"}

    STORAGE_PROVIDER = os.getenv("STORAGE_PROVIDER", "local").lower()
    CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME", "")
    CLOUDINARY_API_KEY = os.getenv("CLOUDINARY_API_KEY", "")
    CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET", "")
    CLOUDINARY_BASE_FOLDER = os.getenv(
        "CLOUDINARY_BASE_FOLDER",
        "hobbyroom/prod"
        if os.getenv("FLASK_ENV", "development").lower() == "production"
        else "hobbyroom/dev",
    )

    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")


def validate_production_config(app) -> None:
    if app.config.get("TESTING"):
        return
    if app.config.get("FLASK_ENV") != "production":
        return
    secret = app.config.get("SECRET_KEY") or ""
    jwt_secret = app.config.get("JWT_SECRET_KEY") or ""
    if not secret or secret == Config._DEV_SECRET or len(secret) < 32:
        raise RuntimeError("SECRET_KEY must be set to a strong 32+ char secret in production.")
    if not jwt_secret or jwt_secret == Config._DEV_JWT_SECRET or len(jwt_secret) < 32:
        raise RuntimeError("JWT_SECRET_KEY must be set to a strong 32+ char secret in production.")
    db_uri = app.config.get("SQLALCHEMY_DATABASE_URI") or ""
    if not db_uri or db_uri.startswith("sqlite"):
        raise RuntimeError("DATABASE_URL must point to PostgreSQL in production.")


class TestConfig(Config):
    TESTING = True
    _test_db_url = os.getenv("TEST_DATABASE_URL")
    SQLALCHEMY_DATABASE_URI = (
        normalize_database_url(_test_db_url) if _test_db_url else "sqlite:///:memory:"
    )
    SQLALCHEMY_ENGINE_OPTIONS = (
        {"pool_pre_ping": True} if _test_db_url else {}
    )
    STORAGE_PROVIDER = "local"
    RATELIMIT_ENABLED = False
