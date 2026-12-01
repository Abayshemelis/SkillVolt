"""Database seeding for languages, educational resources, and verified Google admin assignment."""

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import EducationalResource, Language, User
from app.services.knowledge_base import LEARNING_TOPICS
from app.services.languages import LANGUAGES


def seed_languages(db: Session) -> None:
    """Upsert language registry rows so admins can toggle availability (FR-55)."""
    for code, cfg in LANGUAGES.items():
        row = db.query(Language).filter(Language.code == code).first()
        if row is None:
            db.add(
                Language(
                    name=cfg.name,
                    code=cfg.code,
                    is_active=cfg.is_active,
                )
            )
        else:
            row.name = cfg.name
            if cfg.is_active and not row.is_active:
                row.is_active = True
    db.commit()


def seed_resources(db: Session) -> None:
    """Seed curated educational resources once (FR-44)."""
    existing = db.query(EducationalResource).count()
    if existing > 0:
        return
    for topic in LEARNING_TOPICS:
        for resource in topic.get("resources", []):
            db.add(
                EducationalResource(
                    topic_id=topic["id"],
                    title=resource["title"],
                    source_url=resource["source_url"],
                    verified=bool(resource.get("verified", True)),
                    is_active=True,
                )
            )
    db.commit()


def bootstrap_admin(db: Session) -> None:
    """Ensure configured Google admin account has admin role (never promotes unverified legacy rows)."""
    settings = get_settings()
    target_sub = (settings.admin_google_sub or "").strip()
    target_email = (settings.admin_email or "").strip().lower()

    updated = False
    if target_sub:
        user = db.query(User).filter(User.google_sub == target_sub).first()
        if user is not None and (user.role != "admin" or not user.is_active):
            user.role = "admin"
            user.is_active = True
            updated = True

    if target_email:
        google_users = (
            db.query(User)
            .filter(User.google_sub.isnot(None), User.email == target_email)
            .all()
        )
        for user in google_users:
            if user.role != "admin" or not user.is_active:
                user.role = "admin"
                user.is_active = True
                updated = True

    if updated:
        db.commit()


def run_startup_seed(db: Session) -> None:
    seed_languages(db)
    seed_resources(db)
    bootstrap_admin(db)
