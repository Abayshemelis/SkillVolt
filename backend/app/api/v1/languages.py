"""Language management endpoint (SRS 9.3)."""

from fastapi import APIRouter
from app.services.languages import list_languages

router = APIRouter(tags=["Languages"])


@router.get("/languages")
def get_supported_languages():
    return {
        "languages": [
            {
                "code": lang.code,
                "name": lang.name,
                "native_name": lang.native_name,
                "is_active": lang.is_active,
                "speech_locale": lang.speech_locale,
                "voice_supported": lang.voice_supported,
            }
            for lang in list_languages(include_inactive=True)
        ]
    }

