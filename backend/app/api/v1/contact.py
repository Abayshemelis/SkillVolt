"""Public contact info and validated Contact Us message submission endpoints."""

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.api.v1.deps import (
    _resolve_session_and_user,
    bearer_scheme,
    get_current_user,
    require_admin,
)
from app.core.config import get_settings
from app.core.security import rate_limiter
from app.db.database import get_db
from app.db.models import ContactMessage, User
from app.schemas import ContactMessageRequest, ContactSubmissionResponse
from app.services.notification_service import notify_admin, notify_learner_reply

router = APIRouter(tags=["Contact"])

_URL_PATTERN = re.compile(r"https?://", re.IGNORECASE)


def _hash_ip(raw_ip: str) -> str:
    settings = get_settings()
    return hashlib.sha256(f"{settings.secret_key}:{raw_ip}".encode("utf-8")).hexdigest()


def _valid_public_url(url: str) -> Optional[str]:
    clean = (url or "").strip()
    if clean.startswith("https://") or clean.startswith("http://"):
        return clean
    return None


@router.get("/contact/info")
def get_public_contact_info():
    """Return configured public contact channels (never exposes private credentials)."""
    settings = get_settings()
    social_candidates = [
        ("github", "GitHub", settings.social_github),
        ("linkedin", "LinkedIn", settings.social_linkedin),
        ("x", "X", settings.social_x),
        ("youtube", "YouTube", settings.social_youtube),
    ]
    social_links: List[Dict[str, str]] = []
    for key, label, raw_url in social_candidates:
        href = _valid_public_url(raw_url)
        if href:
            social_links.append({"id": key, "label": label, "url": href})

    return {
        "email": settings.contact_email.strip() or None,
        "phone": settings.contact_phone.strip() or None,
        "location": settings.contact_location.strip() or None,
        "social_links": social_links,
    }


@router.post(
    "/contact",
    response_model=ContactSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_contact_message(
    payload: ContactMessageRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    credentials=Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    """Validate, spam-check, and persist a Contact Us submission in the database."""
    settings = get_settings()
    current_user: Optional[User] = None
    has_cookie = bool(request.cookies.get(settings.session_cookie_name))
    if has_cookie or credentials is not None:
        try:
            _sess, current_user = _resolve_session_and_user(
                request=request,
                credentials=credentials,
                db=db,
                require_csrf_on_cookie_mutation=True,
            )
        except HTTPException as exc:
            if exc.status_code == status.HTTP_403_FORBIDDEN and "CSRF" in str(exc.detail):
                raise
            current_user = None

    # Basic honeypot check (automated bots fill hidden fields)
    if (payload.website or "").strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Submission rejected by spam protection.",
        )

    # Reject link-flood spam
    if len(_URL_PATTERN.findall(payload.message)) > 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please remove excessive links before sending your message.",
        )

    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"contact:{client_ip}", settings.contact_rate_limit_per_minute)

    # Prevent accidental double submission within 5 minutes
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=5)
    recent_dup = (
        db.query(ContactMessage)
        .filter(
            ContactMessage.email == payload.email,
            ContactMessage.subject == payload.subject,
            ContactMessage.message == payload.message,
            ContactMessage.created_at >= cutoff,
        )
        .first()
    )
    if recent_dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="We already received this exact message a moment ago.",
        )

    record = ContactMessage(
        user_id=current_user.id if current_user else None,
        full_name=payload.full_name,
        email=payload.email,
        subject=payload.subject,
        message=payload.message,
        ip_hash=_hash_ip(client_ip),
        status="new",
    )
    db.add(record)
    db.flush()
    notify_admin(
        db,
        kind="contact_submitted",
        title=f"New Contact: {record.subject}",
        body=f"From {record.full_name} ({record.email}): {record.message}",
        target_section="inbox",
        reference_id=record.id,
        background_tasks=background_tasks,
        settings=settings,
    )
    db.commit()
    db.refresh(record)

    return ContactSubmissionResponse(
        id=record.id,
        status=record.status,
        message="Thank you! Your message has been received by the SkillVolt team.",
        created_at=record.created_at,
    )


class ContactStatusUpdateRequest(BaseModel):
    status: Literal["new", "read", "resolved"]
    admin_reply: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("admin_reply")
    @classmethod
    def clean_admin_reply(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return value.replace("\x00", "").strip() or None


@router.get("/contact/my-messages")
def list_my_contact_messages(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return Contact Us inquiries submitted by the authenticated learner, including team replies."""
    rows = (
        db.query(ContactMessage)
        .filter(ContactMessage.user_id == current_user.id)
        .order_by(ContactMessage.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "messages": [
            {
                "id": r.id,
                "subject": r.subject,
                "message": r.message,
                "status": r.status,
                "admin_reply": r.admin_reply,
                "replied_at": r.replied_at.isoformat() if r.replied_at else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.get("/admin/contact-messages")
def list_contact_messages(
    status_filter: Optional[Literal["new", "read", "resolved"]] = Query(default=None, alias="status"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only inbox of persisted contact form messages with optional linked user details."""
    base_query = db.query(ContactMessage)
    total_count = base_query.count()
    new_count = base_query.filter(ContactMessage.status == "new").count()
    read_count = base_query.filter(ContactMessage.status == "read").count()
    resolved_count = base_query.filter(ContactMessage.status == "resolved").count()

    query = base_query
    if status_filter:
        query = query.filter(ContactMessage.status == status_filter)
    rows = query.order_by(ContactMessage.created_at.desc()).limit(200).all()

    user_ids = {r.user_id for r in rows if r.user_id}
    users_by_id = (
        {
            u.id: u
            for u in db.query(User).filter(User.id.in_(user_ids)).all()
        }
        if user_ids
        else {}
    )

    return {
        "counts": {
            "total": total_count,
            "new": new_count,
            "read": read_count,
            "resolved": resolved_count,
        },
        "messages": [
            {
                "id": r.id,
                "user_id": r.user_id,
                "full_name": r.full_name,
                "email": r.email,
                "subject": r.subject,
                "message": r.message,
                "status": r.status,
                "admin_reply": r.admin_reply,
                "replied_at": r.replied_at.isoformat() if r.replied_at else None,
                "created_at": r.created_at.isoformat(),
                "account": (
                    {
                        "id": users_by_id[r.user_id].id,
                        "email": users_by_id[r.user_id].email,
                        "full_name": users_by_id[r.user_id].full_name,
                        "picture_url": users_by_id[r.user_id].picture_url,
                    }
                    if r.user_id and r.user_id in users_by_id
                    else None
                ),
            }
            for r in rows
        ],
    }


@router.patch("/admin/contact-messages/{message_id}")
def update_contact_message_status(
    message_id: str,
    payload: ContactStatusUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Allow team administrators to mark incoming contact inquiries as new, read, or resolved."""
    record = db.query(ContactMessage).filter(ContactMessage.id == message_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Contact message not found.",
        )
    record.status = payload.status
    if payload.admin_reply is not None:
        record.admin_reply = payload.admin_reply
        record.replied_at = datetime.now(timezone.utc)
        if record.user_id:
            notify_learner_reply(
                db,
                recipient_user_id=record.user_id,
                kind="contact_replied",
                title=f"SkillVolt Team replied: {record.subject}",
                body=payload.admin_reply,
                target_section="contact_replies",
                reference_id=record.id,
            )
    db.commit()
    return {
        "id": record.id,
        "status": record.status,
        "admin_reply": record.admin_reply,
        "replied_at": record.replied_at.isoformat() if record.replied_at else None,
    }

