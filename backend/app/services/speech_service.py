"""Modular speech service: validation, capabilities, and Ethio-ASR transcription (FR-24 to FR-31, NFR-19)."""

from __future__ import annotations

import base64
import io
import logging
import struct
import subprocess
import tempfile
import threading
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings
from app.services.languages import get_language
from app.services.speech_text import prepare_text_for_speech

logger = logging.getLogger(__name__)

ALLOWED_AUDIO_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp4",
    "audio/wave",
}

TARGET_SAMPLE_RATE = 16_000


def validate_audio_upload(content: bytes, content_type: str | None, max_size_mb: int) -> str:
    """Validate uploaded audio bytes and MIME type."""
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio recording is empty.",
        )
    if len(content) > max_size_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Audio exceeds the maximum allowed size of {max_size_mb} MB.",
        )
    normalized = (content_type or "").lower().split(";")[0].strip()
    if normalized and normalized not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported audio format. Please record using WebM, WAV, OGG, or MP3, or type your question.",
        )
    return normalized or "audio/webm"


def _ffmpeg_to_wav_mono_16k(audio_bytes: bytes, suffix: str = ".webm") -> bytes:
    """Convert arbitrary browser audio to 16 kHz mono WAV via ffmpeg."""
    with tempfile.TemporaryDirectory(prefix="skillvolt_asr_") as tmp:
        src = Path(tmp) / f"input{suffix}"
        dst = Path(tmp) / "output.wav"
        src.write_bytes(audio_bytes)
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(src),
            "-ac",
            "1",
            "-ar",
            str(TARGET_SAMPLE_RATE),
            "-f",
            "wav",
            str(dst),
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                check=False,
                timeout=60,
            )
        except FileNotFoundError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="ffmpeg is required for Amharic speech recognition. Install ffmpeg or type your question.",
            ) from exc
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Audio conversion timed out. Please record a shorter clip or type your question.",
            ) from exc
        if proc.returncode != 0 or not dst.exists():
            stderr = (proc.stderr or b"").decode("utf-8", errors="ignore")[-400:]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not process the audio recording. {stderr or 'Please try WAV format or type your question.'}",
            )
        return dst.read_bytes()


def _suffix_for_mime(mime_type: str) -> str:
    mapping = {
        "audio/webm": ".webm",
        "audio/ogg": ".ogg",
        "audio/mpeg": ".mp3",
        "audio/mp4": ".m4a",
        "audio/wav": ".wav",
        "audio/x-wav": ".wav",
        "audio/wave": ".wav",
    }
    return mapping.get(mime_type, ".webm")


@dataclass
class TranscriptionResult:
    text: str
    language: str
    provider: str
    confidence: Optional[float] = None


class EthioASREngine:
    """Lazy-loaded Hugging Face CTC ASR for Amharic (Ethio-ASR)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._model = None
        self._processor = None
        self._device = "cpu"
        self._load_error: Optional[str] = None
        self._loaded_model_id: Optional[str] = None

    @property
    def available(self) -> bool:
        if self._model is not None:
            return True
        try:
            import torch  # noqa: F401
            import transformers  # noqa: F401
        except Exception as exc:  # pragma: no cover - depends on optional install
            self._load_error = (
                "ASR dependencies missing. Install with: "
                "pip install -r backend/requirements-asr.txt"
            )
            logger.info("ASR unavailable: %s (%s)", self._load_error, exc)
            return False
        return True

    def status(self) -> Dict[str, Any]:
        settings = get_settings()
        return {
            "enabled": settings.asr_enabled,
            "provider": settings.asr_provider,
            "model_id": settings.asr_model_id,
            "device": settings.asr_device,
            "dependencies_installed": self.available or self._model is not None,
            "model_loaded": self._model is not None,
            "load_error": self._load_error,
            "server_languages": settings.asr_language_list,
        }

    def _ensure_loaded(self) -> None:
        if self._model is not None:
            return
        with self._lock:
            if self._model is not None:
                return
            settings = get_settings()
            try:
                import torch
                from transformers import AutoModelForCTC, AutoProcessor
            except Exception as exc:  # pragma: no cover
                self._load_error = f"ASR dependencies not installed: {exc}"
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=(
                        "Amharic server speech recognition is not installed. "
                        "Run: pip install -r backend/requirements-asr.txt — or type your question."
                    ),
                ) from exc

            device = settings.asr_device
            if device.startswith("cuda"):
                try:
                    if not torch.cuda.is_available():
                        device = "cpu"
                except Exception:
                    device = "cpu"

            model_id = settings.asr_model_id
            logger.info("Loading ASR model %s on %s ...", model_id, device)
            try:
                processor = AutoProcessor.from_pretrained(model_id)
                model = AutoModelForCTC.from_pretrained(model_id)
                model.to(device)
                model.eval()
            except Exception as exc:
                self._load_error = str(exc)
                logger.exception("Failed to load ASR model")
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=(
                        "Could not load the Amharic ASR model. "
                        "Check ASR_MODEL_ID / network access, or type your question."
                    ),
                ) from exc

            self._processor = processor
            self._model = model
            self._device = device
            self._loaded_model_id = model_id
            self._load_error = None
            logger.info("ASR model ready: %s", model_id)

    def transcribe_wav_bytes(self, wav_bytes: bytes, language_code: str) -> TranscriptionResult:
        self._ensure_loaded()
        assert self._model is not None and self._processor is not None

        import numpy as np
        import torch
        import wave

        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            sample_rate = wf.getframerate()
            n_channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            frames = wf.readframes(wf.getnframes())

        if sampwidth != 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported WAV sample width after conversion. Please type your question.",
            )

        audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        if n_channels > 1:
            audio = audio.reshape(-1, n_channels).mean(axis=1)

        if sample_rate != TARGET_SAMPLE_RATE:
            # Lightweight linear resample if ffmpeg somehow left a different rate
            duration = audio.shape[0] / float(sample_rate)
            target_length = max(1, int(duration * TARGET_SAMPLE_RATE))
            indices = np.linspace(0, audio.shape[0] - 1, target_length)
            audio = np.interp(indices, np.arange(audio.shape[0]), audio).astype(np.float32)
            sample_rate = TARGET_SAMPLE_RATE

        inputs = self._processor(audio, sampling_rate=sample_rate, return_tensors="pt", padding=True)
        inputs = {k: v.to(self._device) for k, v in inputs.items()}

        with torch.no_grad():
            logits = self._model(**inputs).logits
            pred_ids = torch.argmax(logits, dim=-1)

        text = self._processor.batch_decode(pred_ids)[0]
        cleaned = " ".join(str(text).split()).strip()
        if not cleaned:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "ድምጽ አልተለየም። እባክዎ በግልጽ ይናገሩ ወይም ጥያቄዎን በጽሑፍ ይጻፉ።"
                    if language_code == "am"
                    else "No speech was recognized. Please speak clearly or type your question."
                ),
            )

        settings = get_settings()
        return TranscriptionResult(
            text=cleaned,
            language=language_code,
            provider=f"ethio_asr:{self._loaded_model_id or settings.asr_model_id}",
        )


_asr_engine = EthioASREngine()


def get_asr_engine() -> EthioASREngine:
    return _asr_engine


def server_asr_supports(language_code: str) -> bool:
    settings = get_settings()
    return (
        settings.asr_enabled
        and settings.asr_provider.lower() in {"ethio", "ethio-asr", "huggingface"}
        and language_code.lower() in settings.asr_language_list
    )


def _gemini_asr_available() -> bool:
    settings = get_settings()
    return bool((settings.gemini_api_key or "").strip())


def _transcribe_with_gemini(audio_bytes: bytes, mime_type: str, language_code: str) -> TranscriptionResult:
    """Fallback cloud ASR via Gemini native audio input when local torch/Ethio-ASR is not installed."""
    settings = get_settings()
    api_key = (settings.gemini_api_key or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Amharic server speech recognition is not installed and GEMINI_API_KEY is not set.",
        )

    lang_name = "Amharic (አማርኛ)" if language_code == "am" else "English"
    b64_audio = base64.b64encode(audio_bytes).decode("ascii")
    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "text": (
                            f"Transcribe the spoken {lang_name} audio accurately. "
                            "Return ONLY the transcribed text, with no extra commentary."
                        )
                    },
                    {
                        "inline_data": {
                            "mime_type": mime_type or "audio/webm",
                            "data": b64_audio,
                        }
                    },
                ]
            }
        ],
        "generationConfig": {"temperature": 0.0, "maxOutputTokens": 300},
    }
    models = [settings.gemini_model, "gemini-3.5-flash", "gemini-3.5-flash-lite"]
    last_err: Optional[Exception] = None
    with httpx.Client(timeout=20.0) as client:
        for model_name in dict.fromkeys(models):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
            try:
                resp = client.post(url, json=payload)
                if resp.status_code in {404, 429, 502, 503}:
                    continue
                resp.raise_for_status()
                candidates = resp.json().get("candidates", [])
                parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
                text = " ".join(p.get("text", "") for p in parts).strip()
                if text:
                    return TranscriptionResult(
                        text=text,
                        language=language_code,
                        provider=f"gemini_asr:{model_name}",
                    )
            except Exception as exc:
                last_err = exc
                continue

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Could not transcribe audio right now ({type(last_err).__name__ if last_err else 'empty'}). Please try again or type your question.",
    )


def _transcribe_with_addis_scribe(audio_bytes: bytes, mime_type: str, language_code: str) -> Optional[TranscriptionResult]:
    """Transcribe Ethiopian languages via Addis Scribe STT when ADDIS_API_KEY is configured."""
    settings = get_settings()
    api_key = (settings.addis_api_key or "").strip()
    if not api_key or language_code not in {"am", "om", "ti", "sid"}:
        return None

    base = settings.addis_base_url.rstrip("/")
    if not base.endswith("/api/v1"):
        base = f"{base}/api/v1"

    ext = _suffix_for_mime(mime_type).lstrip(".") or "webm"
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                f"{base}/scribe/transcribe",
                headers={"x-api-key": api_key},
                data={"language": language_code, "backend": "turbo"},
                files={"audio": (f"recording.{ext}", audio_bytes, mime_type or "audio/webm")},
            )
            resp.raise_for_status()
            data = resp.json()
            text = (
                data.get("text")
                or data.get("transcript")
                or (data.get("data") or {}).get("text", "")
                or ""
            ).strip()
            if text:
                return TranscriptionResult(
                    text=text,
                    language=language_code,
                    provider="addis_scribe",
                )
    except Exception as exc:
        logger.warning("Addis Scribe STT failed for %s: %s", language_code, exc)
    return None


def _transcribe_with_whisper_en(wav_bytes: bytes) -> Optional[TranscriptionResult]:
    """Transcribe English WAV audio locally using open-source Whisper when torch+transformers are installed."""
    try:
        import numpy as np
        import torch
        import wave
        from transformers import pipeline
    except Exception:
        return None

    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sample_rate = wf.getframerate()
        n_channels = wf.getnchannels()
        frames = wf.readframes(wf.getnframes())

    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if n_channels > 1:
        audio = audio.reshape(-1, n_channels).mean(axis=1)

    global _whisper_en_pipe
    if _whisper_en_pipe is None:
        _whisper_en_pipe = pipeline(
            "automatic-speech-recognition",
            model="openai/whisper-tiny.en",
            device=-1,
        )
    result = _whisper_en_pipe({"array": audio, "sampling_rate": sample_rate})
    text = str(result.get("text", "")).strip()
    if not text:
        return None
    return TranscriptionResult(text=text, language="en", provider="whisper-tiny.en")


_whisper_en_pipe = None


def transcribe_uploaded_audio(
    audio_bytes: bytes,
    content_type: str,
    language_code: str,
) -> TranscriptionResult:
    """Convert uploaded browser audio and run language-appropriate STT (Ethio-ASR, Whisper, Addis Scribe, or Gemini)."""
    if not server_asr_supports(language_code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Server speech recognition is not enabled for '{language_code}'. Please type your question.",
        )

    lang_norm = language_code.lower()
    mime = (content_type or "audio/webm").lower().split(";")[0].strip()

    # 1. Amharic: local Ethio-ASR when torch+transformers are available
    if lang_norm == "am" and _asr_engine.available:
        wav_bytes = _ffmpeg_to_wav_mono_16k(audio_bytes, suffix=_suffix_for_mime(mime))
        return _asr_engine.transcribe_wav_bytes(wav_bytes, language_code)

    # 2. Local Ethiopian languages (om, ti, sid, am): try Addis Scribe STT first if ADDIS_API_KEY is set
    if lang_norm in {"am", "om", "ti", "sid"}:
        addis_res = _transcribe_with_addis_scribe(audio_bytes, mime, lang_norm)
        if addis_res is not None:
            return addis_res

    # 3. Gemini Audio ASR (supports en, am, om, ti, sid when GEMINI_API_KEY is set)
    if _gemini_asr_available():
        return _transcribe_with_gemini(audio_bytes, mime, lang_norm)

    # 4. English local Whisper fallback if torch+transformers are installed
    if lang_norm == "en" and _asr_engine.available:
        try:
            wav_bytes = _ffmpeg_to_wav_mono_16k(audio_bytes, suffix=_suffix_for_mime(mime))
            whisper_res = _transcribe_with_whisper_en(wav_bytes)
            if whisper_res is not None:
                return whisper_res
        except Exception as exc:
            logger.warning("Local Whisper EN STT failed: %s", exc)

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            f"Speech-to-text for '{lang_norm}' is currently unavailable "
            "(no reachable ASR provider for this language). Please type your question instead."
        ),
    )


_TTS_VOICE_MAP = {
    "am": "am-ET-MekdesNeural",
    "en": "en-US-AriaNeural",
    "so": "so-SO-UbaxNeural",
}

_MMS_TTS_MODEL_MAP = {
    "om": "facebook/mms-tts-orm",
    "ti": "facebook/mms-tts-tir",
    "sid": "facebook/mms-tts-sid",
    "am": "facebook/mms-tts-amh",
    "so": "facebook/mms-tts-som",
}

_mms_tts_cache: Dict[str, tuple] = {}
_mms_tts_lock = threading.Lock()


def _synthesize_with_mms_tts(text: str, language_code: str) -> bytes:
    """Synthesize native-accent WAV speech using Meta's open-source MMS-TTS VITS models."""
    model_id = _MMS_TTS_MODEL_MAP.get(language_code.lower())
    if not model_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No open-source MMS-TTS model configured for language '{language_code}'.",
        )
    try:
        import numpy as np
        import torch
        import wave
        from transformers import AutoTokenizer, VitsModel
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Local MMS-TTS requires torch and transformers (pip install -r backend/requirements-asr.txt).",
        ) from exc

    with _mms_tts_lock:
        cached = _mms_tts_cache.get(model_id)
        if cached is None:
            tokenizer = AutoTokenizer.from_pretrained(model_id)
            model = VitsModel.from_pretrained(model_id)
            model.eval()
            cached = (tokenizer, model)
            _mms_tts_cache[model_id] = cached
        tokenizer, model = cached

    inputs = tokenizer(text[:1000], return_tensors="pt")
    with torch.no_grad():
        waveform = model(**inputs).waveform.squeeze().cpu().numpy()

    pcm = np.clip(waveform * 32767.0, -32768, 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(getattr(model.config, "sampling_rate", 16000)))
        wf.writeframes(pcm.tobytes())
    return buf.getvalue()


_ADDIS_TTS_VOICES = {
    "am": "am-hamen",
    "om": "om-bikila",
    "ti": "ti-berhane",
    "sid": "sid-tigist",
}


def _unframe_addis_audio_stream(raw: bytes) -> bytes:
    """Decode Addis Voices 2 length-prefixed framing ([4-byte BE len][bytes] ... [0])."""
    if not raw or raw.startswith(b"ID3") or raw[:2] in {b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"}:
        return raw

    out = io.BytesIO()
    offset = 0
    total = len(raw)
    while offset + 4 <= total:
        (chunk_len,) = struct.unpack(">I", raw[offset : offset + 4])
        offset += 4
        if chunk_len == 0:
            break
        if offset + chunk_len > total:
            # Fallback to raw if framing does not match
            return raw if out.tell() == 0 else out.getvalue()
        out.write(raw[offset : offset + chunk_len])
        offset += chunk_len
    return out.getvalue() if out.tell() > 0 else raw


async def _synthesize_with_addis_tts(
    text: str, language_code: str
) -> tuple[Optional[bytes], Optional[str], Optional[str]]:
    """Synthesize native-accent MP3 audio via Addis AI Voices 2 (lightweight HTTP, Render-safe)."""
    settings = get_settings()
    api_key = (settings.addis_api_key or "").strip()
    if not api_key or language_code not in {"am", "om", "ti", "sid"}:
        return None, None, "ADDIS_API_KEY not configured"

    base = settings.addis_base_url.rstrip("/")
    if not base.endswith("/api/v1"):
        base = f"{base}/api/v1"

    payload: Dict[str, Any] = {
        "text": text[:2000],
        "language": language_code,
        "output_format": "mp3_44100",
        "client_request_id": str(uuid.uuid4()),
    }
    if language_code in _ADDIS_TTS_VOICES:
        payload["voice_id"] = _ADDIS_TTS_VOICES[language_code]

    headers = {
        "x-api-key": api_key,
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{base}/voice/generations/stream",
                headers=headers,
                json=payload,
            )
            if resp.status_code in {400, 404, 422}:
                # Discover available voice_id for this language from Addis AI Voices catalog
                voices_resp = await client.get(
                    f"{base}/voice/voices",
                    headers={"x-api-key": api_key},
                    params={"language": language_code},
                )
                if voices_resp.is_success:
                    vdata = voices_resp.json()
                    items = vdata.get("voices") or vdata.get("data") or (vdata if isinstance(vdata, list) else [])
                    if items and isinstance(items[0], dict):
                        vid = items[0].get("voice_id") or items[0].get("id")
                        if vid:
                            payload["voice_id"] = vid
                            payload["client_request_id"] = str(uuid.uuid4())
                            resp = await client.post(
                                f"{base}/voice/generations/stream",
                                headers=headers,
                                json=payload,
                            )
            resp.raise_for_status()
            audio_bytes = _unframe_addis_audio_stream(resp.content)
            if audio_bytes and len(audio_bytes) > 100:
                return audio_bytes, "audio/mpeg", None
            return None, None, "Addis AI returned empty audio"
    except httpx.HTTPStatusError as exc:
        body = (exc.response.text or "")[:160]
        reason = f"Addis AI TTS HTTP {exc.response.status_code}: {body}" if body else f"Addis AI TTS HTTP {exc.response.status_code}"
        logger.warning("%s for %s", reason, language_code)
        return None, None, reason
    except Exception as exc:
        reason = f"Addis AI TTS {type(exc).__name__}"
        logger.warning("%s for %s: %s", reason, language_code, exc)
        return None, None, reason


async def synthesize_speech(text: str, language_code: str = "en") -> tuple[bytes, str]:
    """Synthesize speech audio: Addis AI Voices 2 (when ADDIS_API_KEY set), edge-tts, or MMS-TTS."""
    lang_norm = language_code.lower()
    clean_text = prepare_text_for_speech(text, lang_norm)
    if not clean_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Text for speech synthesis cannot be empty.",
        )

    addis_bytes, addis_mime, addis_err = await _synthesize_with_addis_tts(clean_text, lang_norm)
    if addis_bytes is not None and addis_mime is not None:
        return addis_bytes, addis_mime

    if lang_norm in _TTS_VOICE_MAP:
        try:
            import edge_tts

            voice = _TTS_VOICE_MAP[lang_norm]
            communicate = edge_tts.Communicate(clean_text[:3500], voice=voice)
            buf = io.BytesIO()
            async for chunk in communicate.stream():
                if chunk.get("type") == "audio":
                    buf.write(chunk["data"])
            audio_bytes = buf.getvalue()
            if audio_bytes:
                return audio_bytes, "audio/mpeg"
        except Exception as exc:
            logger.warning("edge-tts synthesis failed for %s: %s", lang_norm, exc)

    if lang_norm in _MMS_TTS_MODEL_MAP:
        try:
            return _synthesize_with_mms_tts(clean_text, lang_norm), "audio/wav"
        except HTTPException as exc:
            if addis_err:
                raise HTTPException(
                    status_code=exc.status_code,
                    detail=f"Voice playback for '{lang_norm}' unavailable ({addis_err}; local MMS-TTS is not installed on this server).",
                ) from exc
            raise

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Could not generate audio right now. Please read the text explanation.",
    )


def get_speech_capabilities(language_code: str) -> Dict[str, Any]:
    """Return speech capability metadata for the requested language."""
    lang = get_language(language_code)
    asr_status = _asr_engine.status()
    configured = server_asr_supports(language_code)
    ethio_ready = bool(asr_status["dependencies_installed"] or asr_status["model_loaded"])
    cloud_ready = _gemini_asr_available() or (
        bool((get_settings().addis_api_key or "").strip())
        and lang.code in {"am", "om", "ti", "sid"}
    )
    uses_server = configured and (ethio_ready or cloud_ready)
    asr_mode = (
        "server_ethio_asr"
        if (lang.code == "am" and ethio_ready)
        else ("server_whisper_en" if (lang.code == "en" and ethio_ready) else ("server_cloud_asr" if cloud_ready else "browser_web_speech_api"))
    )
    return {
        "language": lang.code,
        "speech_locale": lang.speech_locale,
        "voice_supported": lang.voice_supported,
        "asr_mode": asr_mode,
        "tts_mode": "addis_edge_and_mms_tts",
        "fallback": "text",
        "server_asr_configured": configured,
        "server_asr_enabled": uses_server,
        "server_asr_ready": uses_server,
        "asr": asr_status if (configured and lang.code == "am") else None,
        "recommended_client_mode": "media_recorder_upload" if uses_server else "browser_stt",
    }
