"""Security utilities: password hashing, JWT tokens, rate limiting, and file validation."""

import base64
import hashlib
import hmac
import json
import secrets
import time
from collections import defaultdict, deque
from typing import Any, Deque, Dict, Optional

from fastapi import HTTPException, Request, status

from app.core.config import get_settings

# Password hashing using PBKDF2-HMAC-SHA256 (stdlib, constant-time, no C-ext issues)
_PBKDF2_ITERATIONS = 200_000


def hash_password(password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random salt."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), _PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2 hash."""
    try:
        algorithm, iterations_str, salt, expected_hex = stored_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iterations_str),
        )
        return hmac.compare_digest(dk.hex(), expected_hex)
    except (ValueError, TypeError):
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_token(raw_token: str) -> str:
    """Return hex SHA-256 hash of a session or CSRF token for safe storage."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _sign_json_token(payload: Dict[str, Any]) -> str:
    settings = get_settings()
    header = {"alg": "HS256", "typ": "JWT"}
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode('utf-8'))}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode('utf-8'))}"
    )
    signature = hmac.new(
        settings.secret_key.encode("utf-8"),
        signing_input.encode("utf-8"),
        hashlib.sha256,
    ).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def _verify_json_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    header_b64, payload_b64, sig_b64 = token.split(".")
    signing_input = f"{header_b64}.{payload_b64}"
    expected_sig = hmac.new(
        settings.secret_key.encode("utf-8"),
        signing_input.encode("utf-8"),
        hashlib.sha256,
    ).digest()
    actual_sig = _b64url_decode(sig_b64)
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise ValueError("Invalid token signature")
    payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    if int(payload.get("exp", 0)) < int(time.time()):
        raise ValueError("Token expired")
    return payload


def create_access_token(
    subject: str,
    role: str = "learner",
    expires_minutes: Optional[int] = None,
    jti: Optional[str] = None,
) -> str:
    """Create an HS256 session JWT bound to a server-side AuthSession id (jti)."""
    settings = get_settings()
    exp_minutes = expires_minutes or settings.access_token_expire_minutes
    now = int(time.time())
    payload = {
        "sub": subject,
        "role": role,
        "jti": jti or secrets.token_hex(16),
        "typ": "session",
        "iat": now,
        "exp": now + exp_minutes * 60,
    }
    return _sign_json_token(payload)


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and verify an HS256 session JWT token."""
    try:
        payload = _verify_json_token(token)
        token_type = payload.get("typ")
        if token_type not in (None, "session"):
            raise ValueError("Unexpected token purpose")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        ) from exc


def sign_oauth_tx_cookie(data: Dict[str, Any], max_age_seconds: int = 600) -> str:
    """Sign transient OAuth PKCE/state/nonce transaction metadata for HttpOnly storage."""
    now = int(time.time())
    payload = {
        **data,
        "typ": "oauth_tx",
        "iat": now,
        "exp": now + max_age_seconds,
    }
    return _sign_json_token(payload)


def verify_oauth_tx_cookie(token: str) -> Dict[str, Any]:
    """Verify and return transient OAuth transaction metadata."""
    try:
        payload = _verify_json_token(token)
        if payload.get("typ") != "oauth_tx":
            raise ValueError("Invalid transaction token type")
        return payload
    except Exception as exc:
        raise ValueError("Invalid or expired OAuth transaction state.") from exc


class InMemoryRateLimiter:
    """Sliding-window rate limiter per client IP (NFR-10)."""

    def __init__(self) -> None:
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str, limit_per_minute: int) -> None:
        now = time.monotonic()
        window = self._hits[key]
        while window and now - window[0] > 60.0:
            window.popleft()
        if len(window) >= limit_per_minute:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait a moment before sending more requests.",
            )
        window.append(now)

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = InMemoryRateLimiter()


def enforce_rate_limit(request: Request) -> None:
    """FastAPI dependency to enforce per-IP rate limiting on AI endpoints."""
    settings = get_settings()
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(client_ip, settings.rate_limit_per_minute)


# Allowed image signatures (magic bytes) for NFR-11
_ALLOWED_IMAGE_TYPES = {
    "image/png": [b"\x89PNG\r\n\x1a\n"],
    "image/jpeg": [b"\xff\xd8\xff"],
    "image/webp": [b"RIFF"],
}


def validate_image_bytes(content: bytes, content_type: Optional[str], max_size_mb: int) -> str:
    """Validate uploaded image size, MIME type, and magic bytes (FR-36, NFR-11)."""
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    max_bytes = max_size_mb * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Image exceeds the maximum allowed size of {max_size_mb} MB.",
        )

    normalized_type = (content_type or "").lower().split(";")[0].strip()
    if normalized_type not in _ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Please upload a PNG, JPEG, or WebP image.",
        )

    signatures = _ALLOWED_IMAGE_TYPES[normalized_type]
    if not any(content.startswith(sig) for sig in signatures):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image file content. The file does not match its declared image type.",
        )
    if normalized_type == "image/webp" and content[8:12] != b"WEBP":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid WebP image file.",
        )

    return normalized_type

