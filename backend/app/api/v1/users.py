"""User preferences endpoints (SRS 9.2)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.db.database import get_db
from app.db.models import User, UserPreference
from app.schemas import PreferencesResponse, PreferencesUpdate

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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if pref is None:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
    pref.language_code = payload.language_code
    pref.learning_level = payload.learning_level
    pref.technical_term_mode = payload.technical_term_mode
    pref.voice_enabled = payload.voice_enabled
    db.commit()
    return payload

