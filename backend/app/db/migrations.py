"""Idempotent database schema migrations for SQLite and PostgreSQL."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Engine, inspect, text


MIGRATION_001_GOOGLE_AUTH = "001_google_auth_users_and_sessions"
MIGRATION_002_FEEDBACK_USER_AND_STATUS = "002_feedback_user_and_status"
MIGRATION_003_FEEDBACK_CATEGORY = "003_feedback_category"
MIGRATION_004_FEEDBACK_ADMIN_REPLY = "004_feedback_admin_reply"
MIGRATION_005_CONTACT_ADMIN_REPLY = "005_contact_admin_reply"
MIGRATION_006_NOTIFICATIONS_TABLE = "006_notifications_table"


def _migration_applied(engine: Engine, version: str) -> bool:
    with engine.connect() as conn:
        row = conn.execute(
            text("SELECT version FROM schema_migrations WHERE version = :version"),
            {"version": version},
        ).first()
    return row is not None


def _record_migration(engine: Engine, version: str) -> None:
    with engine.begin() as conn:
        existing = conn.execute(
            text("SELECT version FROM schema_migrations WHERE version = :version"),
            {"version": version},
        ).first()
        if existing is None:
            conn.execute(
                text(
                    "INSERT INTO schema_migrations (version, applied_at) "
                    "VALUES (:version, :applied_at)"
                ),
                {"version": version, "applied_at": datetime.now(timezone.utc)},
            )


def _sqlite_migrate_users_for_google_auth(engine: Engine) -> None:
    """Safely upgrade an existing SQLite users table while preserving all rows and FK links."""
    with engine.connect() as conn:
        cols = {row[1]: row for row in conn.execute(text("PRAGMA table_info('users')")).fetchall()}
        indexes = conn.execute(text("PRAGMA index_list('users')")).fetchall()
        email_unique = False
        for idx in indexes:
            idx_name = idx[1]
            is_unique = bool(idx[2])
            if not is_unique:
                continue
            idx_cols = [
                r[2] for r in conn.execute(text(f'PRAGMA index_info("{idx_name}")')).fetchall()
            ]
            if idx_cols == ["email"]:
                email_unique = True
                break

    needed_cols = {"google_sub", "full_name", "picture_url", "last_login_at"}
    password_not_null = bool(cols.get("password_hash") and cols["password_hash"][3] == 1)
    is_active_missing = "is_active" not in cols
    needs_rebuild = (
        bool(needed_cols - set(cols.keys()))
        or password_not_null
        or email_unique
        or is_active_missing
    )
    if not needs_rebuild:
        return

    with engine.begin() as conn:
        conn.execute(text("PRAGMA foreign_keys=OFF"))
        conn.execute(text("DROP TABLE IF EXISTS users_migrated"))
        conn.execute(
            text(
                """
                CREATE TABLE users_migrated (
                    id VARCHAR(36) NOT NULL PRIMARY KEY,
                    google_sub VARCHAR(255),
                    email VARCHAR(255) NOT NULL,
                    full_name VARCHAR(255),
                    picture_url VARCHAR(1000),
                    password_hash VARCHAR(255),
                    role VARCHAR(50) NOT NULL DEFAULT 'learner',
                    is_active BOOLEAN NOT NULL DEFAULT 1,
                    created_at DATETIME NOT NULL,
                    last_login_at DATETIME
                )
                """
            )
        )
        google_sub_expr = "google_sub" if "google_sub" in cols else "NULL"
        full_name_expr = "full_name" if "full_name" in cols else "NULL"
        picture_expr = "picture_url" if "picture_url" in cols else "NULL"
        is_active_expr = "is_active" if "is_active" in cols else "1"
        last_login_expr = "last_login_at" if "last_login_at" in cols else "NULL"
        conn.execute(
            text(
                f"""
                INSERT INTO users_migrated (
                    id, google_sub, email, full_name, picture_url,
                    password_hash, role, is_active, created_at, last_login_at
                )
                SELECT
                    id, {google_sub_expr}, email, {full_name_expr}, {picture_expr},
                    password_hash, role, {is_active_expr}, created_at, {last_login_expr}
                FROM users
                """
            )
        )
        conn.execute(text("DROP TABLE users"))
        conn.execute(text("ALTER TABLE users_migrated RENAME TO users"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_email ON users (email)"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_sub ON users (google_sub)"))
        conn.execute(text("PRAGMA foreign_keys=ON"))


def _postgres_migrate_users_for_google_auth(engine: Engine) -> None:
    """Safely upgrade PostgreSQL users table for Google OAuth while preserving all data."""
    inspector = inspect(engine)
    unique_constraints = inspector.get_unique_constraints("users")
    indexes = inspector.get_indexes("users")

    with engine.begin() as conn:
        for uc in unique_constraints:
            if uc.get("column_names") == ["email"] and uc.get("name"):
                name = uc["name"].replace('"', "")
                conn.execute(text(f'ALTER TABLE users DROP CONSTRAINT IF EXISTS "{name}"'))
        for idx in indexes:
            if idx.get("column_names") == ["email"] and idx.get("unique") and idx.get("name"):
                name = idx["name"].replace('"', "")
                conn.execute(text(f'DROP INDEX IF EXISTS "{name}"'))

        conn.execute(text("ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255)"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255)"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS picture_url VARCHAR(1000)"))
        conn.execute(
            text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE")
        )
        conn.execute(
            text("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ")
        )
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_email ON users (email)"))
        conn.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_sub ON users (google_sub)")
        )


def _migrate_feedback_records(engine: Engine) -> None:
    """Add nullable user_id and review status to feedback_records without losing existing feedback."""
    inspector = inspect(engine)
    if "feedback_records" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("feedback_records")}
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if "user_id" not in cols:
            conn.execute(text("ALTER TABLE feedback_records ADD COLUMN user_id VARCHAR(36)"))
        if "status" not in cols:
            if dialect == "postgresql":
                conn.execute(
                    text("ALTER TABLE feedback_records ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'new'")
                )
            else:
                conn.execute(
                    text("ALTER TABLE feedback_records ADD COLUMN status VARCHAR(20) DEFAULT 'new' NOT NULL")
                )
        conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_feedback_records_user_id ON feedback_records (user_id)")
        )


def _migrate_feedback_category(engine: Engine) -> None:
    """Add non-null feedback category column defaulting existing rows to ai_answer."""
    inspector = inspect(engine)
    if "feedback_records" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("feedback_records")}
    if "category" in cols:
        return
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if dialect == "postgresql":
            conn.execute(
                text(
                    "ALTER TABLE feedback_records ADD COLUMN category VARCHAR(40) NOT NULL DEFAULT 'ai_answer'"
                )
            )
        else:
            conn.execute(
                text(
                    "ALTER TABLE feedback_records ADD COLUMN category VARCHAR(40) DEFAULT 'ai_answer' NOT NULL"
                )
            )


def _migrate_feedback_admin_reply(engine: Engine) -> None:
    """Add nullable admin_reply and replied_at columns to feedback_records."""
    inspector = inspect(engine)
    if "feedback_records" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("feedback_records")}
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if "admin_reply" not in cols:
            conn.execute(text("ALTER TABLE feedback_records ADD COLUMN admin_reply TEXT"))
        if "replied_at" not in cols:
            col_type = "TIMESTAMPTZ" if dialect == "postgresql" else "DATETIME"
            conn.execute(text(f"ALTER TABLE feedback_records ADD COLUMN replied_at {col_type}"))


def _migrate_contact_admin_reply(engine: Engine) -> None:
    """Add nullable admin_reply and replied_at columns to contact_messages."""
    inspector = inspect(engine)
    if "contact_messages" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("contact_messages")}
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if "admin_reply" not in cols:
            conn.execute(text("ALTER TABLE contact_messages ADD COLUMN admin_reply TEXT"))
        if "replied_at" not in cols:
            col_type = "TIMESTAMPTZ" if dialect == "postgresql" else "DATETIME"
            conn.execute(text(f"ALTER TABLE contact_messages ADD COLUMN replied_at {col_type}"))


def run_migrations(engine: Engine) -> None:
    """Apply pending schema migrations idempotently without dropping existing learning records."""
    from app.db import models  # noqa: F401
    from app.db.database import Base

    Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)

    if not _migration_applied(engine, MIGRATION_001_GOOGLE_AUTH):
        if "users" in inspector.get_table_names():
            dialect = engine.dialect.name
            if dialect == "sqlite":
                _sqlite_migrate_users_for_google_auth(engine)
            elif dialect == "postgresql":
                _postgres_migrate_users_for_google_auth(engine)
        _record_migration(engine, MIGRATION_001_GOOGLE_AUTH)

    if not _migration_applied(engine, MIGRATION_002_FEEDBACK_USER_AND_STATUS):
        _migrate_feedback_records(engine)
        _record_migration(engine, MIGRATION_002_FEEDBACK_USER_AND_STATUS)

    if not _migration_applied(engine, MIGRATION_003_FEEDBACK_CATEGORY):
        _migrate_feedback_category(engine)
        _record_migration(engine, MIGRATION_003_FEEDBACK_CATEGORY)

    if not _migration_applied(engine, MIGRATION_004_FEEDBACK_ADMIN_REPLY):
        _migrate_feedback_admin_reply(engine)
        _record_migration(engine, MIGRATION_004_FEEDBACK_ADMIN_REPLY)

    if not _migration_applied(engine, MIGRATION_005_CONTACT_ADMIN_REPLY):
        _migrate_contact_admin_reply(engine)
        _record_migration(engine, MIGRATION_005_CONTACT_ADMIN_REPLY)

    if not _migration_applied(engine, MIGRATION_006_NOTIFICATIONS_TABLE):
        _record_migration(engine, MIGRATION_006_NOTIFICATIONS_TABLE)

