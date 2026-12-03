"""Pydantic schemas for SkillVolt REST API v1."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: str
    google_sub: Optional[str] = None
    email: str
    full_name: Optional[str] = None
    picture_url: Optional[str] = None
    role: str
    is_active: bool = True
    created_at: datetime
    last_login_at: Optional[datetime] = None


class SessionStatusResponse(BaseModel):
    authenticated: bool
    user: Optional[UserResponse] = None


class PreferencesUpdate(BaseModel):
    language_code: str = Field(default="en", max_length=20)
    learning_level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    technical_term_mode: Literal["mixed", "english", "translated"] = "mixed"
    voice_enabled: bool = True


class PreferencesResponse(PreferencesUpdate):
    pass


class HistoryMessage(BaseModel):
    sender: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    explanation_language: str = Field(default="en", max_length=20)
    learning_level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    technical_term_mode: Literal["mixed", "english", "translated"] = "mixed"
    action: Literal["explain", "simplify", "elaborate"] = "explain"
    conversation_id: Optional[str] = None
    history: List[HistoryMessage] = Field(default_factory=list)

    @field_validator("message")
    @classmethod
    def non_empty_message(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Please enter a technology question before sending.")
        return stripped


class AIResponseSchema(BaseModel):
    answer: str
    language: str
    level: str
    examples: List[str] = Field(default_factory=list)
    steps: List[str] = Field(default_factory=list)
    suggested_follow_up: List[str] = Field(default_factory=list)
    analogy: Optional[str] = None
    warnings: List[str] = Field(default_factory=list)
    sources: List[str] = Field(default_factory=list)
    conversation_id: Optional[str] = None
    message_id: Optional[str] = None
    provider_mode: str = "local_fallback"
    provider_error: Optional[str] = None


class FeedbackRequest(BaseModel):
    message_id: Optional[str] = None
    category: Literal[
        "ai_answer",
        "language_quality",
        "topic_request",
        "bug_report",
        "suggestion",
    ] = "ai_answer"
    rating: Literal["helpful", "not_helpful"]
    comment: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.replace("\x00", "").strip()
        return cleaned or None


class ConversationCreateRequest(BaseModel):
    title: str = Field(default="New Learning Session", min_length=1, max_length=255)


class ProgressUpdateRequest(BaseModel):
    topic_id: str
    completion_status: Literal["in_progress", "completed"] = "completed"


class QuizAttemptRequest(BaseModel):
    submitted_answer: str = Field(..., min_length=1, max_length=255)


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    language: str = Field(default="en", max_length=20)
    log_usage: bool = Field(default=True)



class ContactMessageRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    subject: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=10, max_length=4000)
    website: Optional[str] = Field(default="", max_length=200)

    @field_validator("full_name", "subject", "message")
    @classmethod
    def clean_text_fields(cls, v: str) -> str:
        cleaned = v.replace("\x00", "").strip()
        if not cleaned:
            raise ValueError("This field cannot be blank.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def check_full_name_length(cls, v: str) -> str:
        if len(v) < 2:
            raise ValueError("Please enter your full name (at least 2 characters).")
        return v

    @field_validator("subject")
    @classmethod
    def check_subject_length(cls, v: str) -> str:
        if len(v) < 3:
            raise ValueError("Please enter a subject (at least 3 characters).")
        return v

    @field_validator("message")
    @classmethod
    def check_message_length(cls, v: str) -> str:
        if len(v) < 10:
            raise ValueError("Please enter a message (at least 10 characters).")
        return v

    @field_validator("email")
    @classmethod
    def validate_contact_email(cls, v: str) -> str:
        import re

        cleaned = v.strip().lower()
        if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$", cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned


class ContactSubmissionResponse(BaseModel):
    id: str
    status: str
    message: str
    created_at: datetime
