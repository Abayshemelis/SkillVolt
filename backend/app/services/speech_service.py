"""Modular speech service interface (FR-24 to FR-31, NFR-19)."""

from typing import Any, Dict
from fastapi import HTTPException, status

from app.services.languages import get_language

ALLOWED_AUDIO_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp4",
}


def validate_audio_upload(content: bytes, content_type: str | None, max_size_mb: int) -> str:
    """Validate uploaded audio bytes and MIME type."""
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio recording is empty.",
        )
    if len(content) > max_size_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Audio exceeds the maximum allowed size of {max_size_mb} MB.",
        )
    normalized = (content_type or "").lower().split(";")[0].strip()
    if normalized and normalized not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported audio format. Please record using WebM, WAV, OGG, or MP3, or type your question.",
        )
    return normalized or "audio/webm"


def get_speech_capabilities(language_code: str) -> Dict[str, Any]:
    """Return speech capability metadata for the requested language."""
    lang = get_language(language_code)
    return {
        "language": lang.code,
        "speech_locale": lang.speech_locale,
        "voice_supported": lang.voice_supported,
        "asr_mode": "browser_web_speech_api",
        "tts_mode": "browser_speech_synthesis",
        "fallback": "text",
    }

