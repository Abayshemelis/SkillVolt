"""Administration endpoints (FR-54 to FR-57)."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import require_admin
from app.core.config import get_settings
from app.db.database import get_db
from app.db.models import (
    Conversation,
    EducationalResource,
    FeedbackRecord,
    Language,
    Message,
    QuizAttempt,
    User,
)
from app.services.languages import LANGUAGES, get_language

router = APIRouter(prefix="/admin", tags=["Administration"])


class UserUpdateRequest(BaseModel):
    role: Optional[str] = Field(default=None, pattern="^(learner|admin)$")
    is_active: Optional[bool] = None


class LanguageUpdateRequest(BaseModel):
    is_active: bool


class ResourceCreateRequest(BaseModel):
    topic_id: str = Field(..., min_length=1, max_length=100)
    title: str = Field(..., min_length=1, max_length=255)
    source_url: str = Field(..., min_length=5, max_length=500)
    content: Optional[str] = None
    verified: bool = True
    is_active: bool = True


class ResourceUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    source_url: Optional[str] = Field(default=None, min_length=5, max_length=500)
    content: Optional[str] = None
    verified: Optional[bool] = None
    is_active: Optional[bool] = None
    topic_id: Optional[str] = Field(default=None, min_length=1, max_length=100)


@router.get("/users")
def list_users(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return {
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "picture_url": u.picture_url,
                "auth_provider": "google" if u.google_sub else "legacy",
                "role": u.role,
                "is_active": u.is_active,
                "created_at": u.created_at,
                "last_login_at": u.last_login_at,
            }
            for u in users
        ]
    }


@router.patch("/users/{user_id}")
def update_user(
    user_id: str,
    payload: UserUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.id == admin.id and payload.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account.",
        )
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    db.commit()
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
    }


@router.get("/languages")
def list_managed_languages(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = {row.code: row for row in db.query(Language).all()}
    languages = []
    for code, cfg in LANGUAGES.items():
        row = rows.get(code)
        languages.append(
            {
                "code": code,
                "name": cfg.name,
                "native_name": cfg.native_name,
                "is_active": row.is_active if row else cfg.is_active,
                "voice_supported": cfg.voice_supported,
                "speech_locale": cfg.speech_locale,
            }
        )
    return {"languages": languages}


@router.patch("/languages/{code}")
def update_language(
    code: str,
    payload: LanguageUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    normalized = code.lower()
    if normalized not in LANGUAGES:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Language not found.")
    row = db.query(Language).filter(Language.code == normalized).first()
    if row is None:
        cfg = get_language(normalized)
        row = Language(name=cfg.name, code=cfg.code, is_active=payload.is_active)
        db.add(row)
    else:
        row.is_active = payload.is_active
    db.commit()
    return {"code": row.code, "name": row.name, "is_active": row.is_active}


@router.get("/resources")
def list_resources(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(EducationalResource).order_by(EducationalResource.created_at.desc()).all()
    return {
        "resources": [
            {
                "id": r.id,
                "topic_id": r.topic_id,
                "title": r.title,
                "source_url": r.source_url,
                "content": r.content,
                "verified": r.verified,
                "is_active": r.is_active,
                "created_at": r.created_at,
            }
            for r in rows
        ]
    }


@router.post("/resources", status_code=status.HTTP_201_CREATED)
def create_resource(
    payload: ResourceCreateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    resource = EducationalResource(**payload.model_dump())
    db.add(resource)
    db.commit()
    db.refresh(resource)
    return {"id": resource.id, "title": resource.title, "topic_id": resource.topic_id}


@router.patch("/resources/{resource_id}")
def update_resource(
    resource_id: str,
    payload: ResourceUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    resource = db.query(EducationalResource).filter(EducationalResource.id == resource_id).first()
    if resource is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(resource, key, value)
    db.commit()
    return {
        "id": resource.id,
        "title": resource.title,
        "topic_id": resource.topic_id,
        "verified": resource.verified,
        "is_active": resource.is_active,
    }


@router.delete("/resources/{resource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resource(
    resource_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    resource = db.query(EducationalResource).filter(EducationalResource.id == resource_id).first()
    if resource is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found.")
    db.delete(resource)
    db.commit()


@router.get("/monitoring")
def service_monitoring(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    return {
        "generated_at": datetime.now(timezone.utc),
        "service": {
            "name": settings.app_name,
            "version": settings.app_version,
            "environment": settings.environment,
            "ai_provider_configured": bool(settings.effective_api_key),
            "google_oauth_configured": settings.google_oauth_configured,
            "database_backend": (
                "postgresql" if settings.database_url.startswith("postgresql") else "sqlite"
            ),
        },
        "counts": {
            "users": db.query(User).count(),
            "active_users": db.query(User).filter(User.is_active.is_(True)).count(),
            "conversations": db.query(Conversation).count(),
            "messages": db.query(Message).count(),
            "quiz_attempts": db.query(QuizAttempt).count(),
            "feedback": db.query(FeedbackRecord).count(),
            "resources": db.query(EducationalResource).filter(EducationalResource.is_active.is_(True)).count(),
            "active_languages": db.query(Language).filter(Language.is_active.is_(True)).count(),
        },
    }
