"""Database engine and session management (PostgreSQL-ready, SQLite default for MVP)."""

from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """SQLAlchemy declarative base."""


def _normalize_database_url(url: str) -> str:
    """Normalize Neon/Heroku-style postgres:// or postgresql:// URLs to use psycopg v3."""
    normalized = url.strip()
    if normalized.startswith("postgres://"):
        normalized = "postgresql+psycopg://" + normalized[len("postgres://") :]
    elif normalized.startswith("postgresql://"):
        normalized = "postgresql+psycopg://" + normalized[len("postgresql://") :]
    # Neon requires TLS; add sslmode if the operator forgot it
    if normalized.startswith("postgresql+psycopg://") and "sslmode=" not in normalized:
        separator = "&" if "?" in normalized else "?"
        normalized = f"{normalized}{separator}sslmode=require"
    return normalized


def _build_engine():
    settings = get_settings()
    db_url = _normalize_database_url(settings.database_url)
    connect_args = {}
    engine_kwargs = {"future": True}
    if db_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    else:
        engine_kwargs["pool_pre_ping"] = True
        engine_kwargs["pool_recycle"] = 300
    return create_engine(db_url, connect_args=connect_args, **engine_kwargs)


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _sqlite_add_missing_columns() -> None:
    """Best-effort additive migration for local SQLite MVP databases."""
    settings = get_settings()
    if not settings.database_url.startswith("sqlite"):
        return
    statements = [
        "ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT 1 NOT NULL",
    ]
    with engine.begin() as conn:
        for statement in statements:
            try:
                conn.execute(text(statement))
            except Exception:
                # Column already exists
                pass


def init_db() -> None:
    """Create tables if they do not exist, then seed baseline data."""
    from app.db import models  # noqa: F401
    from app.db.seed import run_startup_seed
    from app.services.analytics_service import sync_legacy_analytics_backfill

    Base.metadata.create_all(bind=engine)
    _sqlite_add_missing_columns()
    db = SessionLocal()
    try:
        run_startup_seed(db)
        sync_legacy_analytics_backfill(db)
    finally:
        db.close()

