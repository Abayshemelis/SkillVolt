"""Google OAuth 2.0 / OpenID Connect Authorization Code + PKCE + ID Token service."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlencode, urlparse

import httpx
from fastapi import HTTPException, Request, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import User, UserPreference

GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
_VALID_GOOGLE_ISSUERS = frozenset({"https://accounts.google.com", "accounts.google.com"})
_ALLOWED_REDIRECT_PREFIXES = ("/learn", "/topics", "/dashboard", "/admin", "/about", "/features", "/contact")

_cached_google_request: Optional[google_requests.Request] = None


def _get_google_request() -> google_requests.Request:
    global _cached_google_request
    if _cached_google_request is None:
        _cached_google_request = google_requests.Request()
    return _cached_google_request


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def build_pkce_pair() -> Tuple[str, str]:
    """Generate RFC 7636 PKCE verifier and S256 challenge."""
    code_verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return code_verifier, _b64url(digest)


def sanitize_next_path(raw_next: Optional[str], default: str = "/dashboard") -> str:
    """Restrict post-login redirects strictly to safe relative SPA routes."""
    if not raw_next:
        return default
    cleaned = raw_next.strip()
    if (
        not cleaned.startswith("/")
        or cleaned.startswith("//")
        or "\\" in cleaned
        or "\r" in cleaned
        or "\n" in cleaned
    ):
        return default
    path_only = cleaned.split("?", 1)[0].split("#", 1)[0]
    if path_only == "/":
        return cleaned
    if any(path_only == prefix or path_only.startswith(f"{prefix}/") for prefix in _ALLOWED_REDIRECT_PREFIXES):
        return cleaned
    return default


def is_https_request(request: Request) -> bool:
    forwarded_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    if forwarded_proto:
        return forwarded_proto == "https"
    return request.url.scheme.lower() == "https"


def _request_origin(request: Request) -> str:
    scheme = (
        (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
        or request.url.scheme.lower()
        or "http"
    )
    host = (
        (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()
        or request.headers.get("host")
        or request.url.netloc
    )
    return f"{scheme}://{host}" if host else ""


def resolve_redirect_uri(request: Request, settings: Settings) -> str:
    """Resolve the exact OAuth callback URI matching Google Cloud Console config."""
    configured = (settings.google_redirect_uri or "").strip()
    if configured:
        return configured
    origin = _request_origin(request)
    if not origin:
        return f"http://localhost:5173{settings.api_v1_prefix}/auth/google/callback"
    return f"{origin.rstrip('/')}{settings.api_v1_prefix}/auth/google/callback"


def resolve_frontend_redirect_target(
    request: Request, settings: Settings, relative_path: str
) -> str:
    """Return a browser-safe post-OAuth redirect URL on the active SkillVolt origin."""
    rel = relative_path if relative_path.startswith("/") else f"/{relative_path}"
    req_origin = _request_origin(request)
    configured_frontend = settings.effective_frontend_url
    if not configured_frontend:
        return rel
    req_netloc = urlparse(req_origin).netloc.lower()
    cfg_netloc = urlparse(configured_frontend).netloc.lower()
    # Stay on the exact origin the user arrived from when served behind the same proxy/domain
    if req_netloc and cfg_netloc and req_netloc == cfg_netloc:
        return rel
    if req_netloc in {"localhost:5173", "127.0.0.1:5173"}:
        return rel
    return f"{configured_frontend}{rel}"


def build_google_authorize_url(
    *,
    client_id: str,
    redirect_uri: str,
    state: str,
    nonce: str,
    code_challenge: str,
) -> str:
    """Construct the official Google OAuth 2.0 / OIDC authorization URL."""
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_ENDPOINT}?{urlencode(params)}"


async def exchange_code_for_tokens(
    *,
    code: str,
    code_verifier: str,
    redirect_uri: str,
    settings: Settings,
) -> Dict[str, Any]:
    """Exchange Google authorization code + PKCE verifier server-to-server."""
    payload = {
        "code": code,
        "client_id": settings.google_client_id.strip(),
        "client_secret": settings.google_client_secret.strip(),
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
        "code_verifier": code_verifier,
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_ENDPOINT,
            data=payload,
            headers={"Accept": "application/json"},
        )
    if resp.status_code != 200:
        raise ValueError("Google rejected the authorization code exchange.")
    data = resp.json()
    if not isinstance(data, dict) or not data.get("id_token"):
        raise ValueError("Google token response did not contain a valid id_token.")
    return data


def _sanitize_picture_url(raw_url: Any) -> Optional[str]:
    if not isinstance(raw_url, str):
        return None
    trimmed = raw_url.strip()
    if trimmed.startswith("https://") and len(trimmed) <= 1000:
        return trimmed
    return None


def verify_google_id_token(
    raw_id_token: str,
    expected_client_id: str,
    expected_nonce: str,
) -> Dict[str, Any]:
    """Verify Google ID token signature, issuer, audience, expiry, nonce, and verified claims."""
    if not raw_id_token or not expected_client_id or not expected_nonce:
        raise ValueError("Missing Google ID token validation parameters.")

    claims = google_id_token.verify_oauth2_token(
        raw_id_token,
        _get_google_request(),
        audience=expected_client_id,
    )

    issuer = str(claims.get("iss") or "")
    if issuer not in _VALID_GOOGLE_ISSUERS:
        raise ValueError("Invalid Google token issuer.")

    aud = claims.get("aud")
    if aud != expected_client_id:
        raise ValueError("Invalid Google token audience.")

    token_nonce = str(claims.get("nonce") or "")
    if not token_nonce or not hmac.compare_digest(token_nonce, expected_nonce):
        raise ValueError("Google token nonce mismatch.")

    sub = str(claims.get("sub") or "").strip()
    email = str(claims.get("email") or "").strip().lower()
    if not sub or not email:
        raise ValueError("Google ID token missing subject or email claim.")

    if claims.get("email_verified") is not True:
        raise ValueError("Google account email address is not verified.")

    full_name = claims.get("name")
    clean_name = str(full_name).strip()[:255] if isinstance(full_name, str) and full_name.strip() else None

    return {
        "sub": sub,
        "email": email,
        "email_verified": True,
        "full_name": clean_name,
        "picture_url": _sanitize_picture_url(claims.get("picture")),
    }


def upsert_google_user(
    db: Session,
    profile: Dict[str, Any],
    settings: Settings,
) -> Tuple[User, bool]:
    """
    Create or retrieve a SkillVolt User strictly by Google's immutable `sub` claim.
    Never automatically merges accounts based only on matching email addresses.
    """
    google_sub = profile["sub"]
    verified_email = profile["email"]
    now = datetime.now(timezone.utc)

    target_sub = (settings.admin_google_sub or "").strip()
    target_email = (settings.admin_email or "").strip().lower()
    is_configured_admin = bool(
        (target_sub and google_sub == target_sub)
        or (target_email and profile.get("email_verified") and verified_email == target_email)
    )

    user = db.query(User).filter(User.google_sub == google_sub).first()
    created = False

    if user is not None:
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been deactivated. Contact an administrator.",
            )
        user.email = verified_email
        if profile.get("full_name"):
            user.full_name = profile["full_name"]
        if profile.get("picture_url"):
            user.picture_url = profile["picture_url"]
        user.last_login_at = now
        if is_configured_admin and user.role != "admin":
            user.role = "admin"
    else:
        user = User(
            google_sub=google_sub,
            email=verified_email,
            full_name=profile.get("full_name"),
            picture_url=profile.get("picture_url"),
            password_hash=None,
            role="admin" if is_configured_admin else "learner",
            is_active=True,
            last_login_at=now,
        )
        db.add(user)
        db.flush()
        created = True

    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if pref is None:
        db.add(UserPreference(user_id=user.id))

    return user, created

