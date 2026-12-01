"""Public contact info and validated Contact Us message submission endpoints."""

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_optional_user, require_admin
from app.core.config import get_settings
from app.core.security import rate_limiter
from app.db.database import get_db
from app.db.models import ContactMessage, User
from app.schemas import ContactMessageRequest, ContactSubmissionResponse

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
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Validate, spam-check, and persist a Contact Us submission in the database."""
    settings = get_settings()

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
    db.commit()
    db.refresh(record)

    return ContactSubmissionResponse(
        id=record.id,
        status=record.status,
        message="Thank you! Your message has been received by the SkillVolt team.",
        created_at=record.created_at,
    )


@router.get("/admin/contact-messages")
def list_contact_messages(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only view of persisted contact form messages."""
    rows = (
        db.query(ContactMessage)
        .order_by(ContactMessage.created_at.desc())
        .limit(100)
        .all()
    )
    return {
        "messages": [
            {
                "id": r.id,
                "full_name": r.full_name,
                "email": r.email,
                "subject": r.subject,
                "message": r.message,
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }

