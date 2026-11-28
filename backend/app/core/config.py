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
    # llm_provider: auto | gemini | openrouter | openai
    # auto prefers GEMINI_API_KEY, then OpenRouter/OpenAI-compatible keys
    llm_provider: str = "auto"
    llm_api_key: str = ""
    openrouter_api_key: str = ""
    openai_api_key: str = ""
    gemini_api_key: str = ""
    llm_base_url: str = "https://openrouter.ai/api/v1"
    llm_model: str = "google/gemini-3.5-flash-lite"
    vision_model: str = "google/gemini-3.5-flash-lite"
    gemini_model: str = "gemini-2.0-flash"
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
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
        """Return the active LLM API key for the resolved provider."""
        return self.resolve_llm()["api_key"]

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def resolve_llm(self) -> dict:
        """Resolve which OpenAI-compatible endpoint to use for text + vision."""
        provider = (self.llm_provider or "auto").strip().lower()
        gemini_key = (self.gemini_api_key or "").strip()
        openrouter_key = (self.llm_api_key or self.openrouter_api_key or "").strip()
        openai_key = (self.openai_api_key or "").strip()

        use_gemini = provider == "gemini" or (provider == "auto" and bool(gemini_key))
        if use_gemini and gemini_key:
            return {
                "provider": "gemini",
                "api_key": gemini_key,
                "base_url": self.gemini_base_url.rstrip("/"),
                "model": self.gemini_model,
                "vision_model": self.gemini_model,
            }

        if provider in {"openrouter", "auto"} and openrouter_key:
            return {
                "provider": "openrouter",
                "api_key": openrouter_key,
                "base_url": self.llm_base_url.rstrip("/"),
                "model": self.llm_model,
                "vision_model": self.vision_model,
            }

        if provider in {"openai", "auto"} and openai_key:
            return {
                "provider": "openai",
                "api_key": openai_key,
                "base_url": "https://api.openai.com/v1",
                "model": self.llm_model if not self.llm_model.startswith("google/") else "gpt-4o-mini",
                "vision_model": self.vision_model if not self.vision_model.startswith("google/") else "gpt-4o-mini",
            }

        # Explicit gemini requested but no key → empty (local fallback)
        if provider == "gemini":
            return {
                "provider": "gemini",
                "api_key": "",
                "base_url": self.gemini_base_url.rstrip("/"),
                "model": self.gemini_model,
                "vision_model": self.gemini_model,
            }

        return {
            "provider": "none",
            "api_key": "",
            "base_url": self.llm_base_url.rstrip("/"),
            "model": self.llm_model,
            "vision_model": self.vision_model,
        }


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()

