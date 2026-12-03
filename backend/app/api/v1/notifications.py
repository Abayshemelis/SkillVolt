"""In-app notification feed endpoints for administrators and signed-in learners."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Query, Session

from app.api.v1.deps import get_current_user
from app.db.database import get_db
from app.db.models import Notification, User

router = APIRouter(tags=["Notifications"])


def _scoped_notifications_query(db: Session, current_user: User) -> Query:
    if current_user.role == "admin":
        return db.query(Notification).filter(Notification.audience == "admin")
    return db.query(Notification).filter(
        Notification.audience == "user",
        Notification.recipient_user_id == current_user.id,
    )


def _serialize_notification(item: Notification) -> dict:
    return {
        "id": item.id,
        "audience": item.audience,
        "kind": item.kind,
        "title": item.title,
        "body": item.body,
        "target_section": item.target_section,
        "reference_id": item.reference_id,
        "is_read": bool(item.is_read),
        "read_at": item.read_at.isoformat() if item.read_at else None,
        "created_at": item.created_at.isoformat(),
    }


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return recent notifications scoped strictly to the signed-in caller's role/identity."""
    base_q = _scoped_notifications_query(db, current_user)
    unread_count = base_q.filter(Notification.is_read.is_(False)).count()
    items = base_q.order_by(Notification.created_at.desc()).limit(30).all()
    return {
        "unread_count": unread_count,
        "notifications": [_serialize_notification(item) for item in items],
    }


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mark one notification read after verifying role/ownership authorization."""
    item = db.query(Notification).filter(Notification.id == notification_id).first()
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )

    is_admin_item = item.audience == "admin" and current_user.role == "admin"
    is_owner_item = item.audience == "user" and item.recipient_user_id == current_user.id
    if not (is_admin_item or is_owner_item):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to update this notification.",
        )

    if not item.is_read:
        item.is_read = True
        item.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(item)
    return _serialize_notification(item)


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mark all unread notifications visible to the signed-in caller as read."""
    now = datetime.now(timezone.utc)
    updated = (
        _scoped_notifications_query(db, current_user)
        .filter(Notification.is_read.is_(False))
        .update({"is_read": True, "read_at": now}, synchronize_session=False)
    )
    db.commit()
    return {"marked_read": int(updated)}

