"""Database seeding for languages, educational resources, and optional admin user."""

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.models import EducationalResource, Language, User, UserPreference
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
    """Create or promote the configured admin account (FR-54)."""
    settings = get_settings()
    email = (settings.admin_email or "").strip().lower()
    if not email:
        return

    user = db.query(User).filter(User.email == email).first()
    if user is None:
        if not settings.admin_password or len(settings.admin_password) < 6:
            return
        user = User(
            email=email,
            password_hash=hash_password(settings.admin_password),
            role="admin",
            is_active=True,
        )
        db.add(user)
        db.flush()
        db.add(UserPreference(user_id=user.id))
    else:
        user.role = "admin"
        user.is_active = True
        if settings.admin_password and len(settings.admin_password) >= 6:
            user.password_hash = hash_password(settings.admin_password)
    db.commit()


def run_startup_seed(db: Session) -> None:
    seed_languages(db)
    seed_resources(db)
    bootstrap_admin(db)
