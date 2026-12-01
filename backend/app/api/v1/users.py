"""User preferences endpoints (SRS 9.2)."""

from typing import Optional
from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.db.database import get_db
from app.db.models import User, UserPreference
from app.schemas import PreferencesResponse, PreferencesUpdate
from app.services.analytics_service import record_event

router = APIRouter(prefix="/users", tags=["User Preferences"])


@router.get("/preferences", response_model=PreferencesResponse)
def get_preferences(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if pref is None:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return PreferencesResponse(
        language_code=pref.language_code,
        learning_level=pref.learning_level,
        technical_term_mode=pref.technical_term_mode,
        voice_enabled=pref.voice_enabled,
    )


@router.put("/preferences", response_model=PreferencesResponse)
def update_preferences(
    payload: PreferencesUpdate,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    prev_lang = pref.language_code if pref else None
    if pref is None:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
    pref.language_code = payload.language_code
    pref.learning_level = payload.learning_level
    pref.technical_term_mode = payload.technical_term_mode
    pref.voice_enabled = payload.voice_enabled
    if prev_lang != payload.language_code:
        record_event(
            db,
            event_type="LanguageChanged",
            feature_name="language_selector",
            user_id=current_user.id,
            session_id=x_session_id,
            language_code=payload.language_code,
            metadata={"learning_level": payload.learning_level},
            commit=False,
        )
    db.commit()
    return payload

