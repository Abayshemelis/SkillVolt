"""API dependencies for HttpOnly session cookies, CSRF validation, and RBAC."""

from __future__ import annotations

import hmac
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decode_access_token, hash_token
from app.db.database import get_db
from app.db.models import AuthSession, User

bearer_scheme = HTTPBearer(auto_error=False)
_MUTATING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _resolve_session_and_user(
    *,
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials],
    db: Session,
    require_csrf_on_cookie_mutation: bool = True,
) -> tuple[Optional[AuthSession], Optional[User]]:
    settings = get_settings()
    cookie_token = request.cookies.get(settings.session_cookie_name)
    bearer_token = credentials.credentials if credentials else None

    if cookie_token:
        raw_token = cookie_token
        used_cookie = True
    elif bearer_token:
        raw_token = bearer_token
        used_cookie = False
    else:
        return None, None

    payload = decode_access_token(raw_token)
    user_id = payload.get("sub")
    jti = payload.get("jti")
    if not user_id or not jti:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication session.",
        )

    auth_session = db.query(AuthSession).filter(AuthSession.id == jti).first()
    now = datetime.now(timezone.utc)
    if (
        auth_session is None
        or auth_session.user_id != user_id
        or auth_session.revoked_at is not None
        or (_as_utc(auth_session.expires_at) or now) <= now
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or signed out. Please sign in with Google again.",
        )

    if used_cookie and require_csrf_on_cookie_mutation and request.method.upper() in _MUTATING_METHODS:
        header_csrf = request.headers.get("x-csrf-token") or ""
        cookie_csrf = request.cookies.get(settings.csrf_cookie_name) or ""
        if (
            not header_csrf
            or not cookie_csrf
            or not hmac.compare_digest(header_csrf, cookie_csrf)
            or not hmac.compare_digest(hash_token(header_csrf), auth_session.csrf_token_hash)
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid or missing CSRF security token.",
            )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    last_seen = _as_utc(auth_session.last_seen_at)
    if last_seen is None or now - last_seen > timedelta(seconds=60):
        auth_session.last_seen_at = now
        db.commit()

    return auth_session, user


def get_optional_auth_session(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[Optional[AuthSession], Optional[User]]:
    """Return active (AuthSession, User) when authenticated, or (None, None) cleanly."""
    try:
        return _resolve_session_and_user(
            request=request,
            credentials=credentials,
            db=db,
            require_csrf_on_cookie_mutation=False,
        )
    except HTTPException:
        return None, None


def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Return authenticated user if valid session cookie or Bearer token exists, else None."""
    _sess, user = get_optional_auth_session(request=request, credentials=credentials, db=db)
    return user


def get_current_auth_session(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[AuthSession, User]:
    """Require an active authenticated session (enforces cookie/Bearer + CSRF on mutations)."""
    auth_session, user = _resolve_session_and_user(
        request=request,
        credentials=credentials,
        db=db,
        require_csrf_on_cookie_mutation=True,
    )
    if auth_session is None or user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in with Google.",
        )
    return auth_session, user


def get_current_user(
    session_pair: tuple[AuthSession, User] = Depends(get_current_auth_session),
) -> User:
    """Require an authenticated active user (mandates Google Sign-In)."""
    return session_pair[1]


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Require an administrator role."""
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return current_user
