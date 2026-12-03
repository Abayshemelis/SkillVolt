"""Google OAuth 2.0 / OIDC authentication and secure HttpOnly session endpoints."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlencode

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.api.v1.deps import (
    _resolve_session_and_user,
    bearer_scheme,
    get_current_user,
    get_optional_auth_session,
)
from app.core.config import Settings, get_settings
from app.core.security import (
    create_access_token,
    hash_token,
    sign_oauth_tx_cookie,
    verify_oauth_tx_cookie,
)
from app.db.database import get_db
from app.db.models import AuthSession, User, UserPreference
from app.schemas import SessionStatusResponse, UserResponse
from app.services.analytics_service import end_session, record_event
from app.services.notification_service import notify_admin
from app.services.google_auth import (
    build_google_authorize_url,
    build_pkce_pair,
    exchange_code_for_tokens,
    is_https_request,
    resolve_frontend_redirect_target,
    resolve_redirect_uri,
    sanitize_next_path,
    upsert_google_user,
    verify_google_id_token,
)

router = APIRouter(tags=["Authentication"])


def _user_to_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        google_sub=user.google_sub,
        email=user.email,
        full_name=user.full_name,
        picture_url=user.picture_url,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
    )


def _clear_auth_cookies(response: Response, request: Request, settings: Settings) -> None:
    secure = settings.cookie_secure_for_request(is_https_request(request))
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        samesite=settings.session_cookie_samesite,
        secure=secure,
        httponly=True,
    )
    response.delete_cookie(
        key=settings.csrf_cookie_name,
        path="/",
        samesite=settings.session_cookie_samesite,
        secure=secure,
        httponly=False,
    )


def _clear_oauth_tx_cookie(response: Response, request: Request, settings: Settings) -> None:
    secure = settings.cookie_secure_for_request(is_https_request(request))
    tx_path = f"{settings.api_v1_prefix}/auth/google"
    response.delete_cookie(
        key=settings.oauth_tx_cookie_name,
        path=tx_path,
        samesite="lax",
        secure=secure,
        httponly=True,
    )


def issue_user_session(
    *,
    db: Session,
    user: User,
    request: Request,
    response: Response,
    settings: Settings,
) -> AuthSession:
    """Mint a new DB-backed AuthSession and set HttpOnly session + CSRF cookies."""
    now = datetime.now(timezone.utc)
    ttl_minutes = max(5, int(settings.access_token_expire_minutes))
    csrf_token = secrets.token_urlsafe(32)
    raw_ip = request.client.host if request.client else "unknown"
    ip_hash = hashlib.sha256(f"{settings.secret_key}:{raw_ip}".encode("utf-8")).hexdigest()
    ua = (request.headers.get("user-agent") or "")[:300] or None

    auth_session = AuthSession(
        user_id=user.id,
        csrf_token_hash=hash_token(csrf_token),
        created_at=now,
        last_seen_at=now,
        expires_at=now + timedelta(minutes=ttl_minutes),
        ip_hash=ip_hash,
        user_agent=ua,
    )
    db.add(auth_session)
    db.flush()

    session_jwt = create_access_token(
        subject=user.id,
        role=user.role,
        expires_minutes=ttl_minutes,
        jti=auth_session.id,
    )

    max_age_seconds = ttl_minutes * 60
    secure = settings.cookie_secure_for_request(is_https_request(request))
    response.set_cookie(
        key=settings.session_cookie_name,
        value=session_jwt,
        max_age=max_age_seconds,
        httponly=True,
        samesite=settings.session_cookie_samesite,
        secure=secure,
        path="/",
    )
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf_token,
        max_age=max_age_seconds,
        httponly=False,
        samesite=settings.session_cookie_samesite,
        secure=secure,
        path="/",
    )
    return auth_session


def _login_error_redirect(
    request: Request,
    settings: Settings,
    error_code: str,
    next_path: Optional[str] = None,
) -> RedirectResponse:
    params = {"error": error_code}
    if next_path:
        params["next"] = sanitize_next_path(next_path, default="/dashboard")
    target = resolve_frontend_redirect_target(
        request, settings, f"/login?{urlencode(params)}"
    )
    resp = RedirectResponse(url=target, status_code=status.HTTP_302_FOUND)
    _clear_oauth_tx_cookie(resp, request, settings)
    return resp


@router.get("/auth/google/config")
def google_auth_config():
    """Report non-sensitive Google OAuth readiness to the login page."""
    settings = get_settings()
    return {
        "enabled": settings.google_oauth_configured,
        "provider": "google",
    }


@router.get("/auth/google/login")
def google_login_start(
    request: Request,
    next_path: Optional[str] = Query(default="/dashboard", alias="next"),
):
    """Initiate Google OAuth 2.0 + OIDC Authorization Code flow with PKCE, state, and nonce."""
    settings = get_settings()
    safe_next = sanitize_next_path(next_path, default="/dashboard")

    if not settings.google_oauth_configured:
        return _login_error_redirect(request, settings, "oauth_not_configured", safe_next)

    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    code_verifier, code_challenge = build_pkce_pair()
    redirect_uri = resolve_redirect_uri(request, settings)

    tx_token = sign_oauth_tx_cookie(
        {
            "state": state,
            "nonce": nonce,
            "code_verifier": code_verifier,
            "next": safe_next,
            "redirect_uri": redirect_uri,
        },
        max_age_seconds=600,
    )

    authorize_url = build_google_authorize_url(
        client_id=settings.google_client_id.strip(),
        redirect_uri=redirect_uri,
        state=state,
        nonce=nonce,
        code_challenge=code_challenge,
    )

    response = RedirectResponse(url=authorize_url, status_code=status.HTTP_302_FOUND)
    secure = settings.cookie_secure_for_request(is_https_request(request))
    response.set_cookie(
        key=settings.oauth_tx_cookie_name,
        value=tx_token,
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=secure,
        path=f"{settings.api_v1_prefix}/auth/google",
    )
    return response


@router.get("/auth/google/callback")
async def google_login_callback(
    request: Request,
    background_tasks: BackgroundTasks,
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Validate Google callback state, exchange PKCE code, verify OIDC ID token, and issue session."""
    settings = get_settings()
    if not settings.google_oauth_configured:
        return _login_error_redirect(request, settings, "oauth_not_configured")

    tx_raw = request.cookies.get(settings.oauth_tx_cookie_name) or ""
    if not tx_raw:
        return _login_error_redirect(
            request,
            settings,
            "cancelled" if error == "access_denied" else "invalid_state",
        )

    try:
        tx = verify_oauth_tx_cookie(tx_raw)
    except ValueError:
        return _login_error_redirect(
            request,
            settings,
            "cancelled" if error == "access_denied" else "invalid_state",
        )

    safe_next = sanitize_next_path(tx.get("next"), default="/dashboard")

    if error:
        err_code = "cancelled" if error == "access_denied" else "auth_failed"
        return _login_error_redirect(request, settings, err_code, safe_next)

    expected_state = str(tx.get("state") or "")
    if not code or not state or not expected_state or not hmac.compare_digest(state, expected_state):
        return _login_error_redirect(request, settings, "invalid_state", safe_next)

    try:
        token_data = await exchange_code_for_tokens(
            code=code,
            code_verifier=str(tx.get("code_verifier") or ""),
            redirect_uri=str(tx.get("redirect_uri") or resolve_redirect_uri(request, settings)),
            settings=settings,
        )
        profile = verify_google_id_token(
            raw_id_token=str(token_data.get("id_token") or ""),
            expected_client_id=settings.google_client_id.strip(),
            expected_nonce=str(tx.get("nonce") or ""),
        )
    except Exception:
        return _login_error_redirect(request, settings, "verification_failed", safe_next)

    try:
        user, created = upsert_google_user(db, profile, settings)
    except HTTPException as exc:
        err = "account_disabled" if exc.status_code == status.HTTP_403_FORBIDDEN else "auth_failed"
        db.rollback()
        return _login_error_redirect(request, settings, err, safe_next)

    # Revoke any prior browser session cookie to prevent session fixation
    old_sess, _old_user = get_optional_auth_session(request=request, credentials=None, db=db)
    if old_sess is not None and old_sess.revoked_at is None:
        old_sess.revoked_at = datetime.now(timezone.utc)

    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    record_event(
        db,
        event_type="UserRegistered" if created else "UserLogin",
        feature_name="auth",
        user_id=user.id,
        language_code=pref.language_code if pref else "en",
        metadata={"role": user.role, "provider": "google"},
        commit=False,
    )
    if created and user.role != "admin":
        notify_admin(
            db,
            kind="user_registered",
            title=f"New Learner Joined: {user.full_name or user.email}",
            body=f"{user.email} signed up for SkillVolt with Google Sign-In.",
            target_section="users",
            reference_id=user.id,
            background_tasks=background_tasks,
            settings=settings,
        )

    # Send configured admins directly to /admin unless they targeted a specific tool like /learn or /topics
    target_next = "/admin" if (user.role == "admin" and safe_next in {"/dashboard", "/"}) else safe_next
    redirect_target = resolve_frontend_redirect_target(request, settings, target_next)
    response = RedirectResponse(url=redirect_target, status_code=status.HTTP_302_FOUND)
    _clear_oauth_tx_cookie(response, request, settings)
    issue_user_session(
        db=db,
        user=user,
        request=request,
        response=response,
        settings=settings,
    )
    db.commit()
    return response


@router.get("/auth/session", response_model=SessionStatusResponse)
def get_session_status(
    request: Request,
    response: Response,
    session_pair: tuple[Optional[AuthSession], Optional[User]] = Depends(get_optional_auth_session),
):
    """Return active authenticated session state on page load without leaking errors."""
    settings = get_settings()
    auth_session, user = session_pair
    if auth_session is None or user is None:
        if request.cookies.get(settings.session_cookie_name):
            _clear_auth_cookies(response, request, settings)
        return SessionStatusResponse(authenticated=False, user=None)
    return SessionStatusResponse(authenticated=True, user=_user_to_response(user))


@router.post("/auth/logout")
def logout(
    request: Request,
    response: Response,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    credentials=Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    """Revoke server-side AuthSession, close analytics session, and clear auth cookies."""
    settings = get_settings()
    try:
        auth_session, current_user = _resolve_session_and_user(
            request=request,
            credentials=credentials,
            db=db,
            require_csrf_on_cookie_mutation=True,
        )
    except HTTPException as exc:
        if exc.status_code == status.HTTP_403_FORBIDDEN:
            raise
        auth_session, current_user = None, None

    if auth_session is not None and auth_session.revoked_at is None:
        auth_session.revoked_at = datetime.now(timezone.utc)

    if x_session_id or current_user:
        end_session(
            db,
            session_id=x_session_id,
            user_id=current_user.id if current_user else None,
        )
    if auth_session is not None or x_session_id or current_user:
        db.commit()

    _clear_auth_cookies(response, request, settings)
    return {"message": "Logged out successfully."}


@router.post("/auth/register", status_code=status.HTTP_410_GONE)
def legacy_register_disabled():
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="Password registration is disabled. Please sign in with Google.",
    )


@router.post("/auth/login", status_code=status.HTTP_410_GONE)
def legacy_login_disabled():
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="Password login is disabled. Please sign in with Google.",
    )


@router.get("/users/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return _user_to_response(current_user)
