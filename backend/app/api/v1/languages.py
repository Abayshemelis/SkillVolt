"""Language management endpoint (SRS 9.3)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import Language
from app.services.languages import list_languages

router = APIRouter(tags=["Languages"])


@router.get("/languages")
def get_supported_languages(db: Session = Depends(get_db)):
    """Return languages with admin-managed active flags when present."""
    overrides = {row.code: row.is_active for row in db.query(Language).all()}
    languages = []
    for lang in list_languages(include_inactive=True):
        is_active = overrides.get(lang.code, lang.is_active)
        languages.append(
            {
                "code": lang.code,
                "name": lang.name,
                "native_name": lang.native_name,
                "is_active": is_active,
                "speech_locale": lang.speech_locale,
                "voice_supported": lang.voice_supported and is_active,
            }
        )
    return {"languages": languages}
