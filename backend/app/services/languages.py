"""Modular language registry supporting Amharic, English, and future Ethiopian languages (FR-17 to FR-23)."""

from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class LanguageConfig:
    code: str
    name: str
    native_name: str
    is_active: bool
    speech_locale: str
    voice_supported: bool
    prompt_instruction: str


LANGUAGES: Dict[str, LanguageConfig] = {
    "en": LanguageConfig(
        code="en",
        name="English",
        native_name="English",
        is_active=True,
        speech_locale="en-US",
        voice_supported=True,
        prompt_instruction="Respond in clear, accessible English.",
    ),
    "am": LanguageConfig(
        code="am",
        name="Amharic",
        native_name="አማርኛ",
        is_active=True,
        speech_locale="am-ET",
        voice_supported=True,
        prompt_instruction=(
            "Respond in natural, clear Amharic (አማርኛ) using Ethiopic script. "
            "Follow technical-term preservation rules so learners understand both the local explanation and standard tech terms."
        ),
    ),
    # Extensible foundation for additional Ethiopian languages (SRS Section 7.1, FR-23, NFR-20)
    "om": LanguageConfig(
        code="om",
        name="Afaan Oromo",
        native_name="Afaan Oromoo",
        is_active=False,
        speech_locale="om-ET",
        voice_supported=False,
        prompt_instruction="Respond in clear Afaan Oromo.",
    ),
    "ti": LanguageConfig(
        code="ti",
        name="Tigrinya",
        native_name="ትግርኛ",
        is_active=False,
        speech_locale="ti-ET",
        voice_supported=False,
        prompt_instruction="Respond in clear Tigrinya.",
    ),
    "so": LanguageConfig(
        code="so",
        name="Somali",
        native_name="Soomaali",
        is_active=False,
        speech_locale="so-SO",
        voice_supported=False,
        prompt_instruction="Respond in clear Somali.",
    ),
    "sid": LanguageConfig(
        code="sid",
        name="Sidama",
        native_name="Sidaamu Afoo",
        is_active=False,
        speech_locale="sid-ET",
        voice_supported=False,
        prompt_instruction="Respond in clear Sidama.",
    ),
}


def get_language(code: str) -> LanguageConfig:
    """Return language configuration by code, falling back to English if unknown."""
    return LANGUAGES.get(code.lower(), LANGUAGES["en"])


def list_languages(include_inactive: bool = True) -> List[LanguageConfig]:
    """List supported and planned languages."""
    if include_inactive:
        return list(LANGUAGES.values())
    return [lang for lang in LANGUAGES.values() if lang.is_active]

