"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List, Optional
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
    # llm_provider: auto | gemini | openrouter | openai | addis
    # auto prefers Addis AI for local Ethiopian languages when ADDIS_API_KEY is set,
    # and GEMINI_API_KEY / OpenRouter / OpenAI for English or fallback.
    llm_provider: str = "auto"
    addis_api_key: str = ""
    addis_base_url: str = "https://api.addisassistant.com/api/v1"
    addis_languages: str = "am,om,ti,so,sid"
    llm_api_key: str = ""
    openrouter_api_key: str = ""
    openai_api_key: str = ""
    gemini_api_key: str = ""
    llm_base_url: str = "https://openrouter.ai/api/v1"
    llm_model: str = "google/gemini-3.5-flash-lite"
    vision_model: str = "google/gemini-3.5-flash-lite"
    gemini_model: str = "gemini-3.8-flash"
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    llm_timeout_seconds: float = 12.0

    # Database (PostgreSQL in production, SQLite default for local MVP)
    database_url: str = "sqlite:///./skillvolt.db"

    # Environment: development | production
    environment: str = "development"
    app_timezone: str = "Africa/Addis_Ababa"

    # Optional Google admin assignment (promoted ONLY after verified Google OIDC sign-in)
    admin_email: str = ""
    admin_google_sub: str = ""
    admin_password: str = ""  # Legacy field retained only for env backwards compatibility

    # Optional external admin alert channels (Telegram Bot API + Resend HTTP Email API)
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    resend_api_key: str = ""
    resend_from_email: str = "SkillVolt Alerts <onboarding@resend.dev>"
    alert_email_to: str = ""

    # Google OAuth 2.0 / OpenID Connect configuration
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""
    frontend_url: str = "http://localhost:5173"
    google_site_verification: str = ""

    # Session & CSRF cookie settings
    session_cookie_name: str = "skillvolt_session"
    csrf_cookie_name: str = "skillvolt_csrf"
    oauth_tx_cookie_name: str = "skillvolt_oauth_tx"
    session_cookie_samesite: str = "lax"
    session_cookie_secure: Optional[bool] = None

    # Public contact details (optional — left blank unless explicitly configured)
    contact_email: str = ""
    contact_phone: str = ""
    contact_location: str = ""
    social_github: str = ""
    social_linkedin: str = ""
    social_x: str = ""
    social_youtube: str = ""
    contact_rate_limit_per_minute: int = 5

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
    asr_languages: str = "en,am,om,ti,sid"

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id.strip() and self.google_client_secret.strip())

    @property
    def effective_frontend_url(self) -> str:
        return (self.frontend_url or "").strip().rstrip("/")

    @property
    def telegram_alerts_configured(self) -> bool:
        return bool(self.telegram_bot_token.strip() and self.telegram_chat_id.strip())

    @property
    def effective_alert_email_to(self) -> str:
        return (self.alert_email_to or self.admin_email or "").strip()

    @property
    def email_alerts_configured(self) -> bool:
        return bool(self.resend_api_key.strip() and self.effective_alert_email_to)

    def cookie_secure_for_request(self, is_https: bool = False) -> bool:
        if self.session_cookie_secure is not None:
            return bool(self.session_cookie_secure)
        return bool(self.is_production or is_https)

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

    @property
    def addis_language_list(self) -> List[str]:
        return [code.strip().lower() for code in self.addis_languages.split(",") if code.strip()]

    def resolve_llm(self, language_code: str = "en") -> dict:
        """Resolve which AI endpoint to use for text + vision."""
        provider = (self.llm_provider or "auto").strip().lower()
        addis_key = (self.addis_api_key or "").strip()
        gemini_key = (self.gemini_api_key or "").strip()
        openrouter_key = (self.llm_api_key or self.openrouter_api_key or "").strip()
        openai_key = (self.openai_api_key or "").strip()

        lang_norm = (language_code or "en").strip().lower()
        if addis_key and (
            provider == "addis"
            or (provider == "auto" and lang_norm in self.addis_language_list)
        ):
            return {
                "provider": "addis",
                "api_key": addis_key,
                "base_url": self.addis_base_url.rstrip("/"),
                "model": "Addis-AI",
                "vision_model": self.gemini_model,
            }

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

