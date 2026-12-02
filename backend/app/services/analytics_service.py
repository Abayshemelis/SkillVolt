"""Backend analytics aggregation, session tracking, and event recording service."""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import (
    AnalyticsEvent,
    Conversation,
    LearningProgress,
    Message,
    QuizAttempt,
    User,
    UserPreference,
    UserSession,
)
from app.services.languages import LANGUAGES

SESSION_IDLE_TIMEOUT_SECONDS = 30 * 60  # 30 minutes inactivity window

VALID_EVENT_TYPES = frozenset({
    "UserRegistered",
    "UserLogin",
    "CourseOpened",
    "LessonOpened",
    "LessonCompleted",
    "QuizAttempted",
    "QuizCompleted",
    "AITutorUsed",
    "TextToSpeechUsed",
    "SpeechToTextUsed",
    "LanguageChanged",
    "LearningSessionStarted",
    "LearningSessionEnded",
})

# Only meaningful authenticated actions define an Active User (DAU/WAU/MAU/YAU)
MEANINGFUL_ACTIVE_EVENT_TYPES = frozenset({
    "UserRegistered",
    "UserLogin",
    "CourseOpened",
    "LessonOpened",
    "LessonCompleted",
    "QuizAttempted",
    "QuizCompleted",
    "AITutorUsed",
    "TextToSpeechUsed",
    "SpeechToTextUsed",
})

_SENSITIVE_METADATA_KEYS = frozenset({
    "password",
    "password_hash",
    "token",
    "access_token",
    "secret",
    "authorization",
    "message",
    "content",
    "prompt",
    "transcript",
    "email",
})

# Short-lived in-memory analytics cache invalidated on every write
_analytics_cache: Dict[Tuple[Any, ...], Dict[str, Any]] = {}
_cache_version: int = 0


def _invalidate_cache() -> None:
    global _cache_version
    _cache_version += 1
    _analytics_cache.clear()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _get_app_tz() -> ZoneInfo:
    tz_name = (get_settings().app_timezone or "Africa/Addis_Ababa").strip()
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return ZoneInfo("UTC")


def _sanitize_metadata(metadata: Optional[Dict[str, Any]]) -> Optional[str]:
    if not metadata or not isinstance(metadata, dict):
        return None
    clean: Dict[str, Any] = {}
    for k, v in metadata.items():
        key_str = str(k).strip()[:64]
        if not key_str or key_str.lower() in _SENSITIVE_METADATA_KEYS:
            continue
        if isinstance(v, (str, int, float, bool)) or v is None:
            clean[key_str] = v[:160] if isinstance(v, str) else v
        elif isinstance(v, list):
            clean[key_str] = [str(item)[:80] for item in v[:10]]
    return json.dumps(clean) if clean else None


def _safe_load_metadata(raw_json: Optional[str]) -> Dict[str, Any]:
    if not raw_json:
        return {}
    try:
        parsed = json.loads(raw_json)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _pct_change(current: float, previous: float) -> float:
    if previous <= 0:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / previous) * 100.0, 1)


def touch_or_create_session(
    db: Session,
    *,
    session_id: Optional[str] = None,
    user_id: Optional[str] = None,
    language_code: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Optional[UserSession]:
    """Update an active session heartbeat or create a new session cleanly (no commit unless commit=True via caller)."""
    current_time = _as_utc(now) or _utcnow()
    clean_sid = (session_id or "").strip()[:64] or None

    if clean_sid:
        existing = db.query(UserSession).filter(UserSession.id == clean_sid).first()
        if existing is not None:
            started_utc = _as_utc(existing.started_at) or current_time
            last_utc = _as_utc(existing.last_active_at) or started_utc
            idle_gap = (current_time - last_utc).total_seconds()

            if existing.is_active and idle_gap <= SESSION_IDLE_TIMEOUT_SECONDS:
                if user_id and not existing.user_id:
                    existing.user_id = user_id
                if language_code:
                    existing.language_code = language_code
                if current_time > last_utc:
                    existing.last_active_at = current_time
                existing.duration_seconds = max(
                    existing.duration_seconds,
                    max(0, int((current_time - started_utc).total_seconds())),
                )
                _invalidate_cache()
                return existing

            # Close stale/inactive session accurately at its last_active_at timestamp
            if existing.is_active:
                existing.is_active = False
                existing.ended_at = last_utc
                existing.duration_seconds = max(
                    existing.duration_seconds,
                    max(0, int((last_utc - started_utc).total_seconds())),
                )
            # Start a fresh session with a new ID
            clean_sid = str(uuid.uuid4())

    if not clean_sid and not user_id:
        return None

    new_session = UserSession(
        id=clean_sid or str(uuid.uuid4()),
        user_id=user_id,
        started_at=current_time,
        last_active_at=current_time,
        duration_seconds=0,
        is_active=True,
        language_code=language_code,
    )
    db.add(new_session)
    db.flush()
    _invalidate_cache()
    return new_session


def end_session(
    db: Session,
    *,
    session_id: Optional[str] = None,
    user_id: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Optional[UserSession]:
    """Close an open session cleanly and compute its final duration."""
    current_time = _as_utc(now) or _utcnow()
    session_obj: Optional[UserSession] = None
    if session_id:
        session_obj = db.query(UserSession).filter(UserSession.id == session_id.strip()[:64]).first()
    elif user_id:
        session_obj = (
            db.query(UserSession)
            .filter(UserSession.user_id == user_id, UserSession.is_active.is_(True))
            .order_by(UserSession.last_active_at.desc())
            .first()
        )
    if session_obj is None:
        return None
    if user_id and session_obj.user_id and session_obj.user_id != user_id:
        return None

    started_utc = _as_utc(session_obj.started_at) or current_time
    last_utc = _as_utc(session_obj.last_active_at) or started_utc
    effective_end = current_time
    if (current_time - last_utc).total_seconds() > SESSION_IDLE_TIMEOUT_SECONDS:
        effective_end = last_utc

    session_obj.is_active = False
    session_obj.ended_at = effective_end
    session_obj.last_active_at = max(last_utc, effective_end)
    session_obj.duration_seconds = max(
        session_obj.duration_seconds,
        max(0, int((effective_end - started_utc).total_seconds())),
    )
    _invalidate_cache()
    return session_obj


def record_event(
    db: Session,
    *,
    event_type: str,
    feature_name: str,
    user_id: Optional[str] = None,
    session_id: Optional[str] = None,
    language_code: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    created_at: Optional[datetime] = None,
    commit: bool = True,
) -> AnalyticsEvent:
    """Persist an analytics event and update the linked user session."""
    if event_type not in VALID_EVENT_TYPES:
        raise ValueError(f"Unsupported event_type: {event_type}")

    ts = _as_utc(created_at) or _utcnow()
    session_obj = None
    if session_id or user_id:
        session_obj = touch_or_create_session(
            db,
            session_id=session_id,
            user_id=user_id,
            language_code=language_code,
            now=ts,
        )

    event = AnalyticsEvent(
        user_id=user_id,
        session_id=session_obj.id if session_obj else None,
        event_type=event_type,
        feature_name=feature_name.strip()[:60] or "general",
        language_code=language_code.strip().lower()[:20] if language_code else None,
        metadata_json=_sanitize_metadata(metadata),
        created_at=ts,
    )
    db.add(event)
    if commit:
        db.commit()
    else:
        db.flush()
    _invalidate_cache()
    return event


def sync_legacy_analytics_backfill(db: Session) -> None:
    """Idempotently ensure pre-existing users/conversations/quizzes/progress have baseline events."""
    # Only backfill existing rows that lack corresponding AnalyticsEvent records
    existing_reg_users = {
        row[0]
        for row in db.query(AnalyticsEvent.user_id)
        .filter(AnalyticsEvent.event_type == "UserRegistered", AnalyticsEvent.user_id.isnot(None))
        .all()
    }
    created_any = False

    for u in db.query(User).all():
        if u.id not in existing_reg_users:
            pref = db.query(UserPreference).filter(UserPreference.user_id == u.id).first()
            db.add(
                AnalyticsEvent(
                    user_id=u.id,
                    event_type="UserRegistered",
                    feature_name="auth",
                    language_code=pref.language_code if pref else "en",
                    metadata_json=json.dumps({"role": u.role, "backfilled": True}),
                    created_at=_as_utc(u.created_at) or _utcnow(),
                )
            )
            created_any = True

    if db.query(AnalyticsEvent).filter(AnalyticsEvent.event_type == "AITutorUsed").count() == 0:
        for msg in (
            db.query(Message, Conversation.user_id)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .filter(Message.sender == "user")
            .all()
        ):
            m_obj, uid = msg
            db.add(
                AnalyticsEvent(
                    user_id=uid,
                    event_type="AITutorUsed",
                    feature_name="image_analysis" if m_obj.input_type == "image" else "ai_tutor",
                    metadata_json=json.dumps({"input_type": m_obj.input_type, "backfilled": True}),
                    created_at=_as_utc(m_obj.created_at) or _utcnow(),
                )
            )
            created_any = True

    if db.query(AnalyticsEvent).filter(AnalyticsEvent.event_type == "QuizAttempted").count() == 0:
        for qa in db.query(QuizAttempt).all():
            ts = _as_utc(qa.created_at) or _utcnow()
            db.add(
                AnalyticsEvent(
                    user_id=qa.user_id,
                    event_type="QuizAttempted",
                    feature_name="quizzes",
                    metadata_json=json.dumps({"quiz_id": qa.quiz_id, "score": qa.score, "backfilled": True}),
                    created_at=ts,
                )
            )
            if qa.score >= 100:
                db.add(
                    AnalyticsEvent(
                        user_id=qa.user_id,
                        event_type="QuizCompleted",
                        feature_name="quizzes",
                        metadata_json=json.dumps({"quiz_id": qa.quiz_id, "score": qa.score, "backfilled": True}),
                        created_at=ts,
                    )
                )
            created_any = True

    if db.query(AnalyticsEvent).filter(AnalyticsEvent.event_type.in_(["LessonOpened", "LessonCompleted"])).count() == 0:
        for lp in db.query(LearningProgress).all():
            ev_type = "LessonCompleted" if lp.completion_status == "completed" else "LessonOpened"
            db.add(
                AnalyticsEvent(
                    user_id=lp.user_id,
                    event_type=ev_type,
                    feature_name="lessons",
                    metadata_json=json.dumps({"topic_id": lp.topic_id, "backfilled": True}),
                    created_at=_as_utc(lp.updated_at) or _utcnow(),
                )
            )
            created_any = True

    if created_any:
        db.commit()
        _invalidate_cache()


def resolve_period_windows(
    period: str = "weekly",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Compute timezone-consistent UTC start/end bounds for current and previous periods."""
    tz = _get_app_tz()
    now_utc = _as_utc(now) or _utcnow()
    now_local = now_utc.astimezone(tz)
    today_start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)

    normalized = (period or "weekly").strip().lower()
    if normalized == "custom" and start_date and end_date:
        s_day = datetime.strptime(start_date.strip(), "%Y-%m-%d").replace(tzinfo=tz)
        e_day = datetime.strptime(end_date.strip(), "%Y-%m-%d").replace(tzinfo=tz)
        if e_day < s_day:
            s_day, e_day = e_day, s_day
        curr_start_local = s_day
        curr_end_local = e_day + timedelta(days=1) - timedelta(microseconds=1)
        span = (e_day - s_day) + timedelta(days=1)
        prev_start_local = curr_start_local - span
        prev_end_local = curr_start_local - timedelta(microseconds=1)
        granularity = "day" if span.days <= 45 else ("month" if span.days <= 540 else "year")
    elif normalized == "daily":
        curr_start_local = today_start_local
        curr_end_local = now_local
        prev_start_local = today_start_local - timedelta(days=1)
        prev_end_local = today_start_local - timedelta(microseconds=1)
        granularity = "day"
    elif normalized == "monthly":
        curr_start_local = today_start_local - timedelta(days=29)
        curr_end_local = now_local
        prev_start_local = curr_start_local - timedelta(days=30)
        prev_end_local = curr_start_local - timedelta(microseconds=1)
        granularity = "day"
    elif normalized == "yearly":
        curr_start_local = today_start_local - timedelta(days=364)
        curr_end_local = now_local
        prev_start_local = curr_start_local - timedelta(days=365)
        prev_end_local = curr_start_local - timedelta(microseconds=1)
        granularity = "month"
    else:
        normalized = "weekly"
        curr_start_local = today_start_local - timedelta(days=6)
        curr_end_local = now_local
        prev_start_local = curr_start_local - timedelta(days=7)
        prev_end_local = curr_start_local - timedelta(microseconds=1)
        granularity = "day"

    return {
        "period": normalized,
        "timezone": str(tz),
        "granularity": granularity,
        "now_utc": now_utc,
        "today_start_utc": today_start_local.astimezone(timezone.utc),
        "curr_start": curr_start_local.astimezone(timezone.utc),
        "curr_end": curr_end_local.astimezone(timezone.utc),
        "prev_start": prev_start_local.astimezone(timezone.utc),
        "prev_end": prev_end_local.astimezone(timezone.utc),
        "curr_start_local": curr_start_local,
        "curr_end_local": curr_end_local,
    }


def _distinct_active_user_ids(
    db: Session, start_utc: datetime, end_utc: datetime
) -> set[str]:
    rows = (
        db.query(AnalyticsEvent.user_id)
        .filter(
            AnalyticsEvent.user_id.isnot(None),
            AnalyticsEvent.event_type.in_(MEANINGFUL_ACTIVE_EVENT_TYPES),
            AnalyticsEvent.created_at >= start_utc,
            AnalyticsEvent.created_at <= end_utc,
        )
        .distinct()
        .all()
    )
    return {row[0] for row in rows if row[0]}


def _effective_session_duration(s: UserSession, now_utc: datetime) -> int:
    if not s.is_active and s.duration_seconds is not None:
        return max(0, int(s.duration_seconds))
    started = _as_utc(s.started_at) or now_utc
    last = _as_utc(s.last_active_at) or started
    cap_end = min(now_utc, last + timedelta(seconds=SESSION_IDLE_TIMEOUT_SECONDS))
    return max(int(s.duration_seconds or 0), max(0, int((cap_end - started).total_seconds())))


def _session_metrics_in_window(
    db: Session, start_utc: datetime, end_utc: datetime, now_utc: datetime
) -> Dict[str, Any]:
    rows = (
        db.query(UserSession)
        .filter(
            UserSession.started_at >= start_utc,
            UserSession.started_at <= end_utc,
        )
        .all()
    )
    total_sessions = len(rows)
    auth_sessions = [s for s in rows if s.user_id is not None]
    durations = [_effective_session_duration(s, now_utc) for s in rows]
    avg_duration = round(sum(durations) / len(durations), 1) if durations else 0.0
    total_duration = sum(durations)
    distinct_session_users = len({s.user_id for s in auth_sessions if s.user_id})
    return {
        "total_sessions": total_sessions,
        "authenticated_sessions": len(auth_sessions),
        "distinct_session_users": distinct_session_users,
        "average_session_duration_seconds": avg_duration,
        "total_learning_time_seconds": total_duration,
    }


def _period_snapshot(
    db: Session, start_utc: datetime, end_utc: datetime, now_utc: datetime
) -> Dict[str, Any]:
    total_registered = (
        db.query(func.count(User.id)).filter(User.created_at <= end_utc).scalar() or 0
    )
    new_registrations = (
        db.query(func.count(User.id))
        .filter(User.created_at >= start_utc, User.created_at <= end_utc)
        .scalar()
        or 0
    )
    active_ids = _distinct_active_user_ids(db, start_utc, end_utc)
    active_count = len(active_ids)

    returning_count = 0
    new_active_count = 0
    if active_ids:
        returning_count = (
            db.query(func.count(User.id))
            .filter(User.id.in_(active_ids), User.created_at < start_utc)
            .scalar()
            or 0
        )
        new_active_count = max(0, active_count - returning_count)

    inactive_count = max(0, total_registered - active_count)
    sess = _session_metrics_in_window(db, start_utc, end_utc, now_utc)
    sessions_per_user = (
        round(sess["authenticated_sessions"] / active_count, 2) if active_count > 0 else 0.0
    )

    # Feature / Event counts grouped cleanly in SQL
    event_counts_rows = (
        db.query(AnalyticsEvent.event_type, func.count(AnalyticsEvent.id))
        .filter(
            AnalyticsEvent.created_at >= start_utc,
            AnalyticsEvent.created_at <= end_utc,
        )
        .group_by(AnalyticsEvent.event_type)
        .all()
    )
    ev = {etype: cnt for etype, cnt in event_counts_rows}

    courses_accessed = ev.get("CourseOpened", 0)
    lessons_viewed = ev.get("LessonOpened", 0)
    lessons_completed = ev.get("LessonCompleted", 0)
    quiz_attempts = ev.get("QuizAttempted", 0)
    quiz_completions = ev.get("QuizCompleted", 0)
    quiz_completion_rate = (
        round((quiz_completions / quiz_attempts) * 100.0, 1) if quiz_attempts > 0 else 0.0
    )

    ai_requests = ev.get("AITutorUsed", 0)
    ai_conversations = (
        db.query(func.count(Conversation.id))
        .filter(Conversation.created_at >= start_utc, Conversation.created_at <= end_utc)
        .scalar()
        or 0
    )
    tts_usage = ev.get("TextToSpeechUsed", 0)
    stt_usage = ev.get("SpeechToTextUsed", 0)

    return {
        "total_registered_users": int(total_registered),
        "new_registrations": int(new_registrations),
        "active_users": int(active_count),
        "inactive_users": int(inactive_count),
        "returning_users": int(returning_count),
        "new_active_users": int(new_active_count),
        "total_sessions": int(sess["total_sessions"]),
        "authenticated_sessions": int(sess["authenticated_sessions"]),
        "sessions_per_user": sessions_per_user,
        "average_session_duration_seconds": sess["average_session_duration_seconds"],
        "total_learning_time_seconds": int(sess["total_learning_time_seconds"]),
        "courses_accessed": int(courses_accessed),
        "lessons_viewed": int(lessons_viewed),
        "lessons_completed": int(lessons_completed),
        "quiz_attempts": int(quiz_attempts),
        "quiz_completions": int(quiz_completions),
        "quiz_completion_rate": quiz_completion_rate,
        "ai_conversations": int(ai_conversations),
        "ai_requests": int(ai_requests),
        "tts_usage": int(tts_usage),
        "stt_usage": int(stt_usage),
        "voice_interactions": int(tts_usage + stt_usage),
        "event_counts": ev,
        "_active_ids": active_ids,
    }


def _build_trend_series(
    db: Session, windows: Dict[str, Any]
) -> List[Dict[str, Any]]:
    """Build ordered time-series buckets for user growth, active users, AI, and learning events."""
    tz = _get_app_tz()
    period = windows["period"]
    today_local = windows["now_utc"].astimezone(tz).replace(hour=0, minute=0, second=0, microsecond=0)

    buckets: List[Tuple[str, datetime, datetime]] = []
    if period == "daily":
        # Show last 14 local days up to today for actionable daily trend charts
        for i in range(13, -1, -1):
            b_start = today_local - timedelta(days=i)
            b_end = b_start + timedelta(days=1) - timedelta(microseconds=1)
            buckets.append((b_start.strftime("%b %d"), b_start.astimezone(timezone.utc), b_end.astimezone(timezone.utc)))
    elif period == "weekly":
        # Show last 8 weeks
        for i in range(7, -1, -1):
            b_end = today_local - timedelta(days=i * 7) + timedelta(days=1) - timedelta(microseconds=1)
            b_start = (b_end + timedelta(microseconds=1)) - timedelta(days=7)
            buckets.append((f"Wk {b_start.strftime('%m/%d')}", b_start.astimezone(timezone.utc), b_end.astimezone(timezone.utc)))
    elif period == "monthly":
        # Show last 12 months
        y, m = today_local.year, today_local.month
        month_list = []
        for _ in range(12):
            month_list.append((y, m))
            m -= 1
            if m == 0:
                m = 12
                y -= 1
        month_list.reverse()
        for yr, mo in month_list:
            b_start = datetime(yr, mo, 1, tzinfo=tz)
            next_m = datetime(yr + (1 if mo == 12 else 0), 1 if mo == 12 else mo + 1, 1, tzinfo=tz)
            b_end = next_m - timedelta(microseconds=1)
            buckets.append((b_start.strftime("%b %y"), b_start.astimezone(timezone.utc), b_end.astimezone(timezone.utc)))
    elif period == "yearly":
        # Show last 5 years
        cur_year = today_local.year
        for yr in range(cur_year - 4, cur_year + 1):
            b_start = datetime(yr, 1, 1, tzinfo=tz)
            b_end = datetime(yr + 1, 1, 1, tzinfo=tz) - timedelta(microseconds=1)
            buckets.append((str(yr), b_start.astimezone(timezone.utc), b_end.astimezone(timezone.utc)))
    else:
        # Custom range: split into daily or monthly buckets
        s_loc = windows["curr_start_local"]
        e_loc = windows["curr_end_local"]
        if windows["granularity"] == "month":
            cur = datetime(s_loc.year, s_loc.month, 1, tzinfo=tz)
            while cur <= e_loc:
                nxt = datetime(cur.year + (1 if cur.month == 12 else 0), 1 if cur.month == 12 else cur.month + 1, 1, tzinfo=tz)
                buckets.append((cur.strftime("%b %y"), cur.astimezone(timezone.utc), (nxt - timedelta(microseconds=1)).astimezone(timezone.utc)))
                cur = nxt
        else:
            cur = s_loc
            while cur <= e_loc and len(buckets) < 62:
                nxt = cur + timedelta(days=1)
                buckets.append((cur.strftime("%b %d"), cur.astimezone(timezone.utc), (nxt - timedelta(microseconds=1)).astimezone(timezone.utc)))
                cur = nxt

    if not buckets:
        return []

    range_start = buckets[0][1]
    range_end = buckets[-1][2]

    users = db.query(User.id, User.created_at).filter(User.created_at <= range_end).all()
    events = (
        db.query(AnalyticsEvent.user_id, AnalyticsEvent.event_type, AnalyticsEvent.created_at)
        .filter(AnalyticsEvent.created_at >= range_start, AnalyticsEvent.created_at <= range_end)
        .all()
    )

    series: List[Dict[str, Any]] = []
    for label, b_start, b_end in buckets:
        new_regs = sum(
            1 for _, created_at in users if b_start <= (_as_utc(created_at) or range_start) <= b_end
        )
        cum_users = sum(
            1 for _, created_at in users if (_as_utc(created_at) or range_start) <= b_end
        )
        active_set = set()
        ai_cnt = 0
        learn_cnt = 0
        voice_cnt = 0
        for uid, etype, ts in events:
            ev_ts = _as_utc(ts)
            if ev_ts and b_start <= ev_ts <= b_end:
                if uid and etype in MEANINGFUL_ACTIVE_EVENT_TYPES:
                    active_set.add(uid)
                if etype == "AITutorUsed":
                    ai_cnt += 1
                elif etype in {"CourseOpened", "LessonOpened", "LessonCompleted", "QuizAttempted", "QuizCompleted"}:
                    learn_cnt += 1
                elif etype in {"TextToSpeechUsed", "SpeechToTextUsed"}:
                    voice_cnt += 1
        series.append({
            "label": label,
            "new_registrations": new_regs,
            "total_users": cum_users,
            "active_users": len(active_set),
            "ai_requests": ai_cnt,
            "learning_events": learn_cnt,
            "voice_events": voice_cnt,
        })
    return series


def _feature_and_language_breakdown(
    db: Session, start_utc: datetime, end_utc: datetime
) -> Dict[str, Any]:
    """Compute top features, AI sub-feature usage, and real language distribution."""
    events = (
        db.query(AnalyticsEvent)
        .filter(AnalyticsEvent.created_at >= start_utc, AnalyticsEvent.created_at <= end_utc)
        .all()
    )

    feature_counts: Dict[str, int] = {}
    ai_feature_counts: Dict[str, int] = {}
    lang_event_counts: Dict[str, int] = {}

    for ev in events:
        feature_counts[ev.feature_name] = feature_counts.get(ev.feature_name, 0) + 1
        meta = _safe_load_metadata(ev.metadata_json)
        if ev.event_type == "AITutorUsed":
            action = str(meta.get("action") or "explain")
            input_type = str(meta.get("input_type") or "text")
            if input_type == "image":
                ai_key = "Image Analysis"
            elif input_type == "voice":
                ai_key = "Voice Tutor Question"
            elif action == "simplify":
                ai_key = "Explain Simpler"
            elif action == "elaborate":
                ai_key = "More Technical Detail"
            else:
                ai_key = "Text AI Explanation"
            ai_feature_counts[ai_key] = ai_feature_counts.get(ai_key, 0) + 1

        if ev.language_code:
            code = ev.language_code.lower()
            lang_event_counts[code] = lang_event_counts.get(code, 0) + 1

    # Registered user preference counts
    pref_rows = (
        db.query(UserPreference.language_code, func.count(UserPreference.id))
        .group_by(UserPreference.language_code)
        .all()
    )
    pref_counts = {(code or "en").lower(): int(cnt) for code, cnt in pref_rows}

    total_lang_events = sum(lang_event_counts.values())
    all_codes = list(dict.fromkeys([*LANGUAGES.keys(), *lang_event_counts.keys(), *pref_counts.keys()]))
    language_distribution = []
    for code in all_codes:
        cfg = LANGUAGES.get(code)
        ev_cnt = lang_event_counts.get(code, 0)
        pr_cnt = pref_counts.get(code, 0)
        share = round((ev_cnt / total_lang_events) * 100.0, 1) if total_lang_events > 0 else 0.0
        language_distribution.append({
            "code": code,
            "name": cfg.name if cfg else code.upper(),
            "native_name": cfg.native_name if cfg else code.upper(),
            "event_count": ev_cnt,
            "preference_count": pr_cnt,
            "share_percent": share,
        })
    language_distribution.sort(key=lambda x: (x["event_count"], x["preference_count"]), reverse=True)

    top_features = [
        {"feature": name, "count": cnt}
        for name, cnt in sorted(feature_counts.items(), key=lambda kv: kv[1], reverse=True)
    ]
    top_ai_features = [
        {"feature": name, "count": cnt}
        for name, cnt in sorted(ai_feature_counts.items(), key=lambda kv: kv[1], reverse=True)
    ]

    return {
        "top_features": top_features,
        "top_ai_features": top_ai_features,
        "language_distribution": language_distribution,
    }


def compute_analytics_overview(
    db: Session,
    *,
    period: str = "weekly",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    now: Optional[datetime] = None,
    use_cache: bool = True,
) -> Dict[str, Any]:
    """Aggregate comprehensive platform analytics from real database records."""
    tz_bucket = (
        f"live:{_utcnow().astimezone(_get_app_tz()).strftime('%Y-%m-%d-%H')}"
        if now is None
        else now.isoformat()
    )
    cache_key = (_cache_version, period, start_date, end_date, tz_bucket)
    if use_cache and now is None and cache_key in _analytics_cache:
        return _analytics_cache[cache_key]

    windows = resolve_period_windows(period=period, start_date=start_date, end_date=end_date, now=now)
    now_utc = windows["now_utc"]
    today_start = windows["today_start_utc"]

    # Always compute platform-wide DAU, WAU, MAU, YAU using consistent local day boundaries
    dau_ids = _distinct_active_user_ids(db, today_start, now_utc)
    wau_ids = _distinct_active_user_ids(db, today_start - timedelta(days=6), now_utc)
    mau_ids = _distinct_active_user_ids(db, today_start - timedelta(days=29), now_utc)
    yau_ids = _distinct_active_user_ids(db, today_start - timedelta(days=364), now_utc)

    curr = _period_snapshot(db, windows["curr_start"], windows["curr_end"], now_utc)
    prev = _period_snapshot(db, windows["prev_start"], windows["prev_end"], now_utc)

    prev_ids = prev.pop("_active_ids")
    curr_ids = curr.pop("_active_ids")

    if prev_ids:
        retained = len(prev_ids & curr_ids)
        retention_rate = round((retained / len(prev_ids)) * 100.0, 1)
        churn_rate = round(100.0 - retention_rate, 1)
    else:
        retention_rate = 0.0
        churn_rate = 0.0

    growth = {
        key: _pct_change(curr[key], prev[key])
        for key in (
            "total_registered_users",
            "new_registrations",
            "active_users",
            "returning_users",
            "total_sessions",
            "average_session_duration_seconds",
            "ai_requests",
            "quiz_attempts",
            "lessons_completed",
            "voice_interactions",
        )
    }

    breakdown = _feature_and_language_breakdown(db, windows["curr_start"], windows["curr_end"])
    trends = _build_trend_series(db, windows)

    payload: Dict[str, Any] = {
        "generated_at": now_utc.isoformat(),
        "timezone": windows["timezone"],
        "period": windows["period"],
        "range": {
            "start": windows["curr_start"].isoformat(),
            "end": windows["curr_end"].isoformat(),
            "previous_start": windows["prev_start"].isoformat(),
            "previous_end": windows["prev_end"].isoformat(),
        },
        "active_user_summary": {
            "dau": len(dau_ids),
            "wau": len(wau_ids),
            "mau": len(mau_ids),
            "yau": len(yau_ids),
        },
        "current": curr,
        "previous": prev,
        "growth": growth,
        "retention": {
            "previous_active_users": len(prev_ids),
            "retained_users": len(prev_ids & curr_ids) if prev_ids else 0,
            "retention_rate": retention_rate,
            "churn_rate": churn_rate,
        },
        "trends": trends,
        **breakdown,
    }
    if use_cache and now is None:
        _analytics_cache[cache_key] = payload
    return payload


def _build_single_user_analytics(db: Session, user: User, now_utc: datetime) -> Dict[str, Any]:
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    sessions = db.query(UserSession).filter(UserSession.user_id == user.id).all()
    events = db.query(AnalyticsEvent).filter(AnalyticsEvent.user_id == user.id).all()
    progress_rows = db.query(LearningProgress).filter(LearningProgress.user_id == user.id).all()
    quiz_rows = db.query(QuizAttempt).filter(QuizAttempt.user_id == user.id).all()

    total_learning_seconds = sum(_effective_session_duration(s, now_utc) for s in sessions)
    event_timestamps = [_as_utc(e.created_at) for e in events if e.created_at]
    session_timestamps = [_as_utc(s.last_active_at) for s in sessions if s.last_active_at]
    all_ts = [t for t in [*event_timestamps, *session_timestamps] if t is not None]
    last_active = max(all_ts) if all_ts else _as_utc(user.created_at)

    courses_accessed = sum(1 for e in events if e.event_type == "CourseOpened")
    lessons_completed = max(
        sum(1 for e in events if e.event_type == "LessonCompleted"),
        sum(1 for p in progress_rows if p.completion_status == "completed"),
    )
    ai_usage = sum(1 for e in events if e.event_type == "AITutorUsed")
    tts_usage = sum(1 for e in events if e.event_type == "TextToSpeechUsed")
    stt_usage = sum(1 for e in events if e.event_type == "SpeechToTextUsed")
    quiz_attempts = max(
        sum(1 for e in events if e.event_type == "QuizAttempted"),
        len(quiz_rows),
    )
    quiz_completions = max(
        sum(1 for e in events if e.event_type == "QuizCompleted"),
        sum(1 for q in quiz_rows if q.score >= 100),
    )

    return {
        "user_id": user.id,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "registration_date": (_as_utc(user.created_at) or now_utc).isoformat(),
        "last_active_date": last_active.isoformat() if last_active else None,
        "total_sessions": len(sessions),
        "total_learning_time_seconds": int(total_learning_seconds),
        "courses_accessed": int(courses_accessed),
        "lessons_completed": int(lessons_completed),
        "ai_feature_usage": int(ai_usage),
        "tts_usage": int(tts_usage),
        "stt_usage": int(stt_usage),
        "quiz_attempts": int(quiz_attempts),
        "quiz_completions": int(quiz_completions),
        "preferred_language": pref.language_code if pref else "en",
    }


def compute_user_analytics_list(
    db: Session,
    *,
    search: str = "",
    page: int = 1,
    page_size: int = 20,
) -> Dict[str, Any]:
    now_utc = _utcnow()
    q = db.query(User)
    if search.strip():
        q = q.filter(User.email.ilike(f"%{search.strip()}%"))
    total = q.count()
    users = (
        q.order_by(User.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "users": [_build_single_user_analytics(db, u, now_utc) for u in users],
    }


def get_user_analytics_detail(db: Session, user_id: str) -> Optional[Dict[str, Any]]:
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        return None
    now_utc = _utcnow()
    summary = _build_single_user_analytics(db, user, now_utc)
    recent_events = (
        db.query(AnalyticsEvent)
        .filter(AnalyticsEvent.user_id == user.id)
        .order_by(AnalyticsEvent.created_at.desc())
        .limit(25)
        .all()
    )
    summary["recent_activity"] = [
        {
            "event_id": ev.id,
            "event_type": ev.event_type,
            "feature_name": ev.feature_name,
            "language_code": ev.language_code,
            "session_id": ev.session_id,
            "metadata": _safe_load_metadata(ev.metadata_json),
            "timestamp": (_as_utc(ev.created_at) or now_utc).isoformat(),
        }
        for ev in recent_events
    ]
    return summary


def get_paginated_activity(
    db: Session,
    *,
    page: int = 1,
    page_size: int = 20,
    event_type: Optional[str] = None,
    feature_name: Optional[str] = None,
    user_id: Optional[str] = None,
    start_utc: Optional[datetime] = None,
    end_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    q = db.query(AnalyticsEvent, User.email).outerjoin(User, AnalyticsEvent.user_id == User.id)
    if event_type:
        q = q.filter(AnalyticsEvent.event_type == event_type)
    if feature_name:
        q = q.filter(AnalyticsEvent.feature_name == feature_name)
    if user_id:
        q = q.filter(AnalyticsEvent.user_id == user_id)
    if start_utc:
        q = q.filter(AnalyticsEvent.created_at >= start_utc)
    if end_utc:
        q = q.filter(AnalyticsEvent.created_at <= end_utc)

    total = q.count()
    rows = (
        q.order_by(AnalyticsEvent.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    items = [
        {
            "event_id": ev.id,
            "user_id": ev.user_id,
            "user_email": email or "Guest",
            "session_id": ev.session_id,
            "event_type": ev.event_type,
            "feature_name": ev.feature_name,
            "language_code": ev.language_code,
            "metadata": _safe_load_metadata(ev.metadata_json),
            "timestamp": (_as_utc(ev.created_at) or _utcnow()).isoformat(),
        }
        for ev, email in rows
    ]
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": items,
    }


def _csv_safe(value: Any) -> Any:
    """Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR) in exported cells."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


def export_analytics_csv(
    db: Session,
    *,
    period: str = "weekly",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> str:
    """Render a clean CSV report combining overview KPIs, period trends, features, languages, and users."""
    overview = compute_analytics_overview(
        db, period=period, start_date=start_date, end_date=end_date, use_cache=False
    )
    users_data = compute_user_analytics_list(db, page=1, page_size=500)["users"]

    buf = io.StringIO()
    writer = csv.writer(buf)

    writer.writerow(["SkillVolt Analytics Report"])
    writer.writerow(["Generated At (UTC)", overview["generated_at"]])
    writer.writerow(["Timezone", overview["timezone"]])
    writer.writerow(["Period", overview["period"]])
    writer.writerow(["Current Window", overview["range"]["start"], overview["range"]["end"]])
    writer.writerow(["Previous Window", overview["range"]["previous_start"], overview["range"]["previous_end"]])
    writer.writerow([])

    writer.writerow(["Overview Active Users", "Count"])
    for k, v in overview["active_user_summary"].items():
        writer.writerow([k.upper(), v])
    writer.writerow([])

    writer.writerow(["Metric", "Current Period", "Previous Period", "Change (%)"])
    curr = overview["current"]
    prev = overview["previous"]
    growth = overview["growth"]
    for key in (
        "total_registered_users",
        "new_registrations",
        "active_users",
        "inactive_users",
        "returning_users",
        "new_active_users",
        "total_sessions",
        "sessions_per_user",
        "average_session_duration_seconds",
        "total_learning_time_seconds",
        "courses_accessed",
        "lessons_viewed",
        "lessons_completed",
        "quiz_attempts",
        "quiz_completions",
        "quiz_completion_rate",
        "ai_conversations",
        "ai_requests",
        "tts_usage",
        "stt_usage",
        "voice_interactions",
    ):
        writer.writerow([key, curr.get(key, 0), prev.get(key, 0), growth.get(key, "")])
    writer.writerow(["retention_rate_percent", overview["retention"]["retention_rate"], "", ""])
    writer.writerow(["churn_rate_percent", overview["retention"]["churn_rate"], "", ""])
    writer.writerow([])

    writer.writerow(["Trend Period", "New Registrations", "Total Users", "Active Users", "AI Requests", "Learning Events", "Voice Events"])
    for pt in overview["trends"]:
        writer.writerow([
            pt["label"],
            pt["new_registrations"],
            pt["total_users"],
            pt["active_users"],
            pt["ai_requests"],
            pt["learning_events"],
            pt["voice_events"],
        ])
    writer.writerow([])

    writer.writerow(["Language Code", "Language Name", "Usage Events", "Preference Count", "Share (%)"])
    for lang in overview["language_distribution"]:
        writer.writerow([lang["code"], lang["name"], lang["event_count"], lang["preference_count"], lang["share_percent"]])
    writer.writerow([])

    writer.writerow(["User Email", "Role", "Active", "Registered At", "Last Active", "Sessions", "Learning Time (s)", "Courses", "Lessons Done", "AI Usage", "Quiz Attempts", "Preferred Language"])
    for u in users_data:
        writer.writerow([
            _csv_safe(u["email"]),
            _csv_safe(u["role"]),
            u["is_active"],
            u["registration_date"],
            u["last_active_date"] or "",
            u["total_sessions"],
            u["total_learning_time_seconds"],
            u["courses_accessed"],
            u["lessons_completed"],
            u["ai_feature_usage"],
            u["quiz_attempts"],
            _csv_safe(u["preferred_language"]),
        ])

    return buf.getvalue()
