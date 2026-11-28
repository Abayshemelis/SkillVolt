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
    email: str
    role: str
    is_active: bool = True
    created_at: datetime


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
    rating: Literal["helpful", "not_helpful"]
    comment: Optional[str] = Field(default=None, max_length=1000)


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

