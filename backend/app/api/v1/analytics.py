"""Analytics tracking, session lifecycle, and admin reporting endpoints."""

from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_optional_user, require_admin
from app.db.database import get_db
from app.db.models import User
from app.services.analytics_service import (
    compute_analytics_overview,
    compute_user_analytics_list,
    end_session,
    export_analytics_csv,
    get_paginated_activity,
    get_user_analytics_detail,
    record_event,
    resolve_period_windows,
    touch_or_create_session,
)

router = APIRouter(tags=["Analytics"])


class ClientEventRequest(BaseModel):
    event_type: Literal[
        "CourseOpened",
        "LessonOpened",
        "LessonCompleted",
        "TextToSpeechUsed",
        "SpeechToTextUsed",
        "LanguageChanged",
    ]
    feature_name: str = Field(..., min_length=1, max_length=60)
    language_code: Optional[str] = Field(default=None, max_length=20)
    session_id: Optional[str] = Field(default=None, max_length=64)
    metadata: Optional[Dict[str, Any]] = None


class SessionHeartbeatRequest(BaseModel):
    session_id: Optional[str] = Field(default=None, max_length=64)
    language_code: Optional[str] = Field(default=None, max_length=20)


class SessionEndRequest(BaseModel):
    session_id: Optional[str] = Field(default=None, max_length=64)


@router.post("/analytics/session/heartbeat")
def session_heartbeat(
    payload: SessionHeartbeatRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Start or extend a deduplicated browser learning session."""
    sid = payload.session_id or x_session_id
    sess = touch_or_create_session(
        db,
        session_id=sid,
        user_id=current_user.id if current_user else None,
        language_code=payload.language_code,
    )
    if sess is None:
        return {"session_id": None, "duration_seconds": 0}
    db.commit()
    return {
        "session_id": sess.id,
        "duration_seconds": sess.duration_seconds,
        "is_active": sess.is_active,
    }


@router.post("/analytics/session/end")
def session_end(
    payload: SessionEndRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Finalize session duration cleanly on logout or tab close."""
    sid = payload.session_id or x_session_id
    sess = end_session(
        db,
        session_id=sid,
        user_id=current_user.id if current_user else None,
    )
    if sess is None:
        return {"ended": False}
    db.commit()
    return {
        "ended": True,
        "session_id": sess.id,
        "duration_seconds": sess.duration_seconds,
    }


@router.post("/analytics/events", status_code=status.HTTP_201_CREATED)
def track_client_event(
    payload: ClientEventRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Record meaningful client-side educational interactions (course/lesson opens, browser voice, language choice)."""
    ev = record_event(
        db,
        event_type=payload.event_type,
        feature_name=payload.feature_name,
        user_id=current_user.id if current_user else None,
        session_id=payload.session_id or x_session_id,
        language_code=payload.language_code,
        metadata=payload.metadata,
    )
    return {
        "event_id": ev.id,
        "session_id": ev.session_id,
        "event_type": ev.event_type,
    }


@router.get("/admin/analytics/overview")
def admin_analytics_overview(
    period: Literal["daily", "weekly", "monthly", "yearly", "custom"] = Query(default="weekly"),
    start_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Return aggregated platform analytics, DAU/WAU/MAU/YAU, period comparisons, and chart series."""
    if period == "custom" and (not start_date or not end_date):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both start_date and end_date (YYYY-MM-DD) are required for custom period.",
        )
    return compute_analytics_overview(db, period=period, start_date=start_date, end_date=end_date)


@router.get("/admin/analytics/users")
def admin_analytics_users(
    search: str = Query(default="", max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """List individual user analytics metrics with search and pagination (no private content exposed)."""
    return compute_user_analytics_list(db, search=search, page=page, page_size=page_size)


@router.get("/admin/analytics/users/{user_id}")
def admin_analytics_user_detail(
    user_id: str,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Inspect a single user's aggregated engagement metrics and non-sensitive recent activity."""
    detail = get_user_analytics_detail(db, user_id)
    if detail is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return detail


@router.get("/admin/analytics/activity")
def admin_analytics_activity(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    event_type: Optional[str] = Query(default=None, max_length=50),
    feature_name: Optional[str] = Query(default=None, max_length=60),
    user_id: Optional[str] = Query(default=None, max_length=36),
    period: Optional[Literal["daily", "weekly", "monthly", "yearly", "custom"]] = Query(default=None),
    start_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Return paginated activity timeline filtered by period, event type, feature, or user."""
    start_utc = None
    end_utc = None
    if period and (period != "custom" or (start_date and end_date)):
        win = resolve_period_windows(period=period, start_date=start_date, end_date=end_date)
        start_utc = win["curr_start"]
        end_utc = win["curr_end"]
    return get_paginated_activity(
        db,
        page=page,
        page_size=page_size,
        event_type=event_type,
        feature_name=feature_name,
        user_id=user_id,
        start_utc=start_utc,
        end_utc=end_utc,
    )


@router.get("/admin/analytics/export")
def admin_analytics_export(
    period: Literal["daily", "weekly", "monthly", "yearly", "custom"] = Query(default="weekly"),
    start_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Download a CSV report of platform analytics and user engagement for the selected period."""
    if period == "custom" and (not start_date or not end_date):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both start_date and end_date (YYYY-MM-DD) are required for custom export.",
        )
    csv_body = export_analytics_csv(db, period=period, start_date=start_date, end_date=end_date)
    filename = f"skillvolt-analytics-{period}.csv"
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

