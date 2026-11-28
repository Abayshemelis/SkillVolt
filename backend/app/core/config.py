"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """SkillVolt backend configuration."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SkillVolt API"
    app_version: str = "1.0.0"
    api_v1_prefix: str = "/api/v1"

    # AI Provider settings (kept strictly on backend - NFR-06)
    llm_api_key: str = ""
    openrouter_api_key: str = ""
    openai_api_key: str = ""
    llm_base_url: str = "https://openrouter.ai/api/v1"
    llm_model: str = "google/gemini-2.0-flash-001"
    vision_model: str = "google/gemini-2.0-flash-001"
    llm_timeout_seconds: float = 25.0

    # Database (PostgreSQL in production, SQLite default for local MVP)
    database_url: str = "sqlite:///./skillvolt.db"

    # Environment: development | production
    environment: str = "development"

    # Bootstrap admin account (optional). On startup, creates/promotes this user.
    admin_email: str = ""
    admin_password: str = ""

    # Security & Rate Limiting
    secret_key: str = "skillvolt-dev-secret-change-in-production"
    access_token_expire_minutes: int = 60 * 24 * 7
    rate_limit_per_minute: int = 30
    max_image_size_mb: int = 5
    max_audio_size_mb: int = 10
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Amharic / local-language ASR (self-hosted Ethio-ASR)
    # Install optional deps: pip install -r backend/requirements-asr.txt
    asr_enabled: bool = True
    asr_provider: str = "ethio"
    asr_model_id: str = "badrex/Ethio-ASR-amharic"
    asr_device: str = "cpu"
    asr_languages: str = "am"

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def asr_language_list(self) -> List[str]:
        return [code.strip().lower() for code in self.asr_languages.split(",") if code.strip()]

    @property
    def effective_api_key(self) -> str:
        """Return the first configured LLM API key."""
        return self.llm_api_key or self.openrouter_api_key or self.openai_api_key

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

