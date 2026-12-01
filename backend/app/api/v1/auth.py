"""Authentication endpoints (SRS 9.1)."""

from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_optional_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_db
from app.db.models import User, UserPreference
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserResponse
from app.services.analytics_service import end_session, record_event

router = APIRouter(tags=["Authentication"])


@router.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    db: Session = Depends(get_db),
):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )
    user = User(email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    db.flush()
    db.add(UserPreference(user_id=user.id))
    record_event(
        db,
        event_type="UserRegistered",
        feature_name="auth",
        user_id=user.id,
        session_id=x_session_id,
        language_code="en",
        metadata={"role": user.role},
        commit=False,
    )
    db.commit()
    token = create_access_token(subject=user.id, role=user.role)
    return TokenResponse(access_token=token)


@router.post("/auth/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact an administrator.",
        )
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    record_event(
        db,
        event_type="UserLogin",
        feature_name="auth",
        user_id=user.id,
        session_id=x_session_id,
        language_code=pref.language_code if pref else "en",
        metadata={"role": user.role},
        commit=False,
    )
    db.commit()
    token = create_access_token(subject=user.id, role=user.role)
    return TokenResponse(access_token=token)


@router.post("/auth/logout")
def logout(
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    if x_session_id or current_user:
        end_session(
            db,
            session_id=x_session_id,
            user_id=current_user.id if current_user else None,
        )
        db.commit()
    return {"message": "Logged out successfully."}


@router.get("/users/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        role=current_user.role,
        is_active=current_user.is_active,
        created_at=current_user.created_at,
    )

