import os
import re
import sys
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from config import Config, build_engine_options, normalize_database_url

REQUIRED_TABLES = {
    "users",
    "hobby_spaces",
    "hobby_records",
    "projects",
    "alembic_version",
}


def redact_url(raw_url: str) -> str:
    try:
        return make_url(raw_url).render_as_string(hide_password=True)
    except Exception:
        return re.sub(r"://[^@]+@", "://***:***@", raw_url)


def redact_error(msg: str) -> str:
    return re.sub(r"://[^@\s]+@", "://***:***@", msg)


def verify_target(label: str, raw_url: str) -> bool:
    uri = normalize_database_url(raw_url)
    safe_uri = redact_url(uri)
    print(f"[{label}] Checking connection: {safe_uri}")

    options = build_engine_options(uri)
    if not uri.startswith("sqlite"):
        connect_args = dict(options.get("connect_args", {}))
        connect_args.setdefault("connect_timeout", 5)
        options["connect_args"] = connect_args
    engine = create_engine(uri, **options)
    try:
        with engine.connect() as conn:
            if uri.startswith("sqlite"):
                ver = conn.execute(text("SELECT sqlite_version()")).scalar()
                print(f"[{label}] Connected to SQLite {ver}")
            else:
                ver = conn.execute(text("SELECT version()")).scalar()
                print(f"[{label}] Connected: {ver}")
                if not ver or "PostgreSQL" not in str(ver):
                    print(f"[{label}] ERROR: Unexpected database version response.")
                    return False

            tables = set(inspect(conn).get_table_names())
            missing = sorted(REQUIRED_TABLES - tables)
            if missing:
                print(
                    f"[{label}] ERROR: Missing expected tables: {', '.join(missing)}. "
                    "Run 'flask db upgrade' first."
                )
                return False

            rev = conn.execute(text("SELECT version_num FROM alembic_version")).scalar()
            print(
                f"[{label}] Schema OK ({len(tables)} tables accessible, alembic revision: {rev})"
            )
        return True
    except Exception as exc:
        print(f"[{label}] ERROR: Connection failed: {redact_error(str(exc))}")
        return False
    finally:
        engine.dispose()


def main() -> int:
    ok = verify_target("DATABASE_URL (App)", Config.SQLALCHEMY_DATABASE_URI)
    direct_env = os.getenv("DIRECT_DATABASE_URL")
    if direct_env:
        ok = verify_target("DIRECT_DATABASE_URL (Migrations)", direct_env) and ok
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
