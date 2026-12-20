import os
import re
from flask import Flask, send_from_directory
from sqlalchemy import event
from sqlalchemy.engine import Engine
from werkzeug.exceptions import HTTPException
from config import Config, validate_production_config


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record):
    if type(dbapi_connection).__module__.startswith("sqlite3"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
from app.extensions import cors, db, jwt, limiter, migrate
from app.routes.admin import admin_bp
from app.routes.auth import auth_bp
from app.routes.challenges_resources import cr_bp
from app.routes.hobbies import hobbies_bp
from app.routes.inbox_notifications import social_bp
from app.routes.journeys import journeys_bp
from app.routes.posts import posts_bp
from app.routes.spaces import spaces_bp
from app.routes.users import users_bp
from app.utils.responses import error, ok


def create_app(config_class=Config) -> Flask:
    flask_app = Flask(__name__)
    flask_app.config.from_object(config_class)
    validate_production_config(flask_app)

    os.makedirs(flask_app.config["UPLOAD_FOLDER"], exist_ok=True)
    os.makedirs(os.path.join(flask_app.root_path, "..", "instance"), exist_ok=True)

    db.init_app(flask_app)
    migrate.init_app(flask_app, db)
    jwt.init_app(flask_app)
    cors.init_app(
        flask_app,
        resources={
            r"/api/*": {
                "origins": flask_app.config["CORS_ORIGINS"],
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization"],
            }
        },
        supports_credentials=True,
    )
    limiter.init_app(flask_app)

    # Import models for Flask-Migrate discovery
    from app import models  # noqa: F401

    flask_app.register_blueprint(auth_bp)
    flask_app.register_blueprint(users_bp)
    flask_app.register_blueprint(hobbies_bp)
    flask_app.register_blueprint(posts_bp)
    flask_app.register_blueprint(spaces_bp)
    flask_app.register_blueprint(journeys_bp)
    flask_app.register_blueprint(cr_bp)
    flask_app.register_blueprint(social_bp)
    flask_app.register_blueprint(admin_bp)

    @flask_app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if flask_app.config.get("FLASK_ENV") == "production":
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response

    @flask_app.get("/api/v1/health")
    def health():
        return ok({"status": "healthy", "service": "hobbyroom-api"})

    @flask_app.get("/uploads/<path:filename>")
    def serve_upload(filename: str):
        return send_from_directory(flask_app.config["UPLOAD_FOLDER"], filename)

    @jwt.unauthorized_loader
    def handle_missing_token(_reason):
        return error("UNAUTHORIZED", "Authentication required.", 401)

    @jwt.invalid_token_loader
    def handle_invalid_token(_reason):
        return error("UNAUTHORIZED", "Invalid authentication token.", 401)

    @jwt.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return error("TOKEN_EXPIRED", "Authentication token has expired.", 401)

    @flask_app.errorhandler(404)
    def handle_404(_err):
        return error("NOT_FOUND", "The requested resource was not found.", 404)

    @flask_app.errorhandler(413)
    def handle_413(_err):
        return error("PAYLOAD_TOO_LARGE", "Uploaded file exceeds size limit.", 413)

    @flask_app.errorhandler(500)
    def handle_500(err):
        try:
            db.session.rollback()
        except Exception:
            pass
        orig = getattr(err, "original_exception", err)
        safe_msg = re.sub(r"://[^@\s]+@", "://***:***@", str(orig))
        flask_app.logger.error("Unhandled server error (%s): %s", type(orig).__name__, safe_msg)
        return error("INTERNAL_ERROR", "An unexpected server error occurred.", 500)

    @flask_app.errorhandler(Exception)
    def handle_exception(err):
        if isinstance(err, HTTPException):
            return err
        return handle_500(err)

    return flask_app
