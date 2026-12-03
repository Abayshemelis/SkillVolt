"""Administration endpoints (FR-54 to FR-57)."""

from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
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
from app.services.notification_service import dispatch_external_admin_alert, notify_learner_reply

router = APIRouter(prefix="/admin", tags=["Administration"])


class UserUpdateRequest(BaseModel):
    role: Optional[str] = Field(default=None, pattern="^(learner|admin)$")
    is_active: Optional[bool] = None


class LanguageUpdateRequest(BaseModel):
    is_active: bool


def _validate_http_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
        raise ValueError("Resource URL must start with https:// or http://.")
    return cleaned


class ResourceCreateRequest(BaseModel):
    topic_id: str = Field(..., min_length=1, max_length=100)
    title: str = Field(..., min_length=1, max_length=255)
    source_url: str = Field(..., min_length=5, max_length=500)
    content: Optional[str] = None
    verified: bool = True
    is_active: bool = True

    @field_validator("source_url")
    @classmethod
    def check_source_url(cls, v: str) -> str:
        return _validate_http_url(v) or ""


class ResourceUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    source_url: Optional[str] = Field(default=None, min_length=5, max_length=500)
    content: Optional[str] = None
    verified: Optional[bool] = None
    is_active: Optional[bool] = None
    topic_id: Optional[str] = Field(default=None, min_length=1, max_length=100)

    @field_validator("source_url")
    @classmethod
    def check_source_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_http_url(v)


class FeedbackStatusUpdateRequest(BaseModel):
    status: Literal["new", "reviewed"] = "reviewed"
    admin_reply: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("admin_reply")
    @classmethod
    def clean_admin_reply(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return v.replace("\x00", "").strip() or None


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


@router.get("/feedback")
def list_learner_feedback(
    rating_filter: Optional[Literal["helpful", "not_helpful"]] = Query(default=None, alias="rating"),
    status_filter: Optional[Literal["new", "reviewed"]] = Query(default=None, alias="status"),
    category_filter: Optional[
        Literal["ai_answer", "language_quality", "topic_request", "bug_report", "suggestion", "general"]
    ] = Query(default=None, alias="category"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only view of AI answer ratings and general learner feedback submissions."""
    base_query = db.query(FeedbackRecord)
    total_count = base_query.count()
    helpful_count = base_query.filter(FeedbackRecord.rating == "helpful").count()
    not_helpful_count = base_query.filter(FeedbackRecord.rating == "not_helpful").count()
    new_count = base_query.filter(FeedbackRecord.status == "new").count()
    reviewed_count = base_query.filter(FeedbackRecord.status == "reviewed").count()
    ai_answer_count = base_query.filter(FeedbackRecord.category == "ai_answer").count()
    general_count = base_query.filter(FeedbackRecord.category != "ai_answer").count()

    query = base_query
    if rating_filter:
        query = query.filter(FeedbackRecord.rating == rating_filter)
    if status_filter:
        query = query.filter(FeedbackRecord.status == status_filter)
    if category_filter == "general":
        query = query.filter(FeedbackRecord.category != "ai_answer")
    elif category_filter:
        query = query.filter(FeedbackRecord.category == category_filter)
    rows = query.order_by(FeedbackRecord.created_at.desc()).limit(200).all()

    msg_ids = {r.message_id for r in rows if r.message_id}
    msgs_by_id = (
        {m.id: m for m in db.query(Message).filter(Message.id.in_(msg_ids)).all()}
        if msg_ids
        else {}
    )

    conv_ids = {m.conversation_id for m in msgs_by_id.values()}
    convs_by_id = (
        {c.id: c for c in db.query(Conversation).filter(Conversation.id.in_(conv_ids)).all()}
        if conv_ids
        else {}
    )

    user_ids = {r.user_id for r in rows if r.user_id} | {
        c.user_id for c in convs_by_id.values() if c.user_id
    }
    users_by_id = (
        {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}
        if user_ids
        else {}
    )

    items = []
    for r in rows:
        ai_msg = msgs_by_id.get(r.message_id) if r.message_id else None
        conv = convs_by_id.get(ai_msg.conversation_id) if ai_msg else None
        resolved_uid = r.user_id or (conv.user_id if conv else None)
        learner = users_by_id.get(resolved_uid) if resolved_uid else None
        answer_preview = None
        if ai_msg and ai_msg.content:
            answer_preview = (
                ai_msg.content[:220] + "..." if len(ai_msg.content) > 220 else ai_msg.content
            )
        items.append(
            {
                "id": r.id,
                "user_id": resolved_uid,
                "message_id": r.message_id,
                "category": getattr(r, "category", None) or ("ai_answer" if r.message_id else "suggestion"),
                "rating": r.rating,
                "comment": r.comment,
                "status": r.status or "new",
                "admin_reply": r.admin_reply,
                "replied_at": r.replied_at.isoformat() if r.replied_at else None,
                "created_at": r.created_at.isoformat(),
                "learner": (
                    {
                        "id": learner.id,
                        "email": learner.email,
                        "full_name": learner.full_name,
                        "picture_url": learner.picture_url,
                    }
                    if learner
                    else None
                ),
                "conversation_title": conv.title if conv else None,
                "answer_preview": answer_preview,
            }
        )

    return {
        "counts": {
            "total": total_count,
            "helpful": helpful_count,
            "not_helpful": not_helpful_count,
            "new": new_count,
            "reviewed": reviewed_count,
            "ai_answer": ai_answer_count,
            "general": general_count,
        },
        "feedback": items,
    }


@router.patch("/feedback/{feedback_id}")
def update_feedback_status(
    feedback_id: str,
    payload: FeedbackStatusUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Mark learner feedback as reviewed, attach an admin response, or reopen as new."""
    record = db.query(FeedbackRecord).filter(FeedbackRecord.id == feedback_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Feedback record not found.",
        )
    record.status = payload.status
    if payload.admin_reply is not None:
        record.admin_reply = payload.admin_reply
        record.replied_at = datetime.now(timezone.utc)
        if record.user_id and record.user_id != admin.id:
            notify_learner_reply(
                db,
                recipient_user_id=record.user_id,
                kind="feedback_replied",
                title="SkillVolt Team replied to your feedback",
                body=payload.admin_reply,
                target_section="feedback_replies",
                reference_id=record.id,
            )
    db.commit()
    return {
        "id": record.id,
        "status": record.status,
        "admin_reply": record.admin_reply,
        "replied_at": record.replied_at.isoformat() if record.replied_at else None,
    }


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
            "telegram_alerts_configured": settings.telegram_alerts_configured,
            "email_alerts_configured": settings.email_alerts_configured,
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


@router.post("/notifications/test-alerts")
def test_external_alerts(
    _admin: User = Depends(require_admin),
):
    """Send a diagnostic test ping to configured Telegram and Resend alert channels."""
    settings = get_settings()
    return dispatch_external_admin_alert(
        kind="contact_submitted",
        title="SkillVolt Alert Connection Test",
        body="Live diagnostic alert triggered from Admin Console -> System Health.",
        target_section="monitoring",
        settings=settings,
    )
