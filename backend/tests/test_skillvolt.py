"""Backend test suite covering SRS Section 15.2 test cases and API contracts."""

import base64
import datetime as dt
import json
import os
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import NameOID
from fastapi.testclient import TestClient

# Ensure backend/ is importable and use an isolated test database
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))
os.environ["DATABASE_URL"] = "sqlite:///./test_skillvolt.db"
os.environ["LLM_API_KEY"] = ""
os.environ["OPENROUTER_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""

from app.core.security import create_access_token, hash_token, rate_limiter  # noqa: E402
from app.db.database import Base, SessionLocal, engine  # noqa: E402
from app.db.models import AuthSession, User, UserPreference  # noqa: E402
from app.main import app  # noqa: E402
from app.services.ai_engine import AIProvider, TeachingRequest, teaching_engine  # noqa: E402
from app.services.analytics_service import _invalidate_cache  # noqa: E402


def _make_test_rsa_bundle():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "accounts.google.com")])
    now = dt.datetime.now(dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(priv.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(minutes=5))
        .not_valid_after(now + dt.timedelta(days=1))
        .sign(priv, hashes.SHA256())
    )
    pem = cert.public_bytes(serialization.Encoding.PEM).decode("ascii")
    return priv, pem


_TEST_RSA_PRIV, _TEST_RSA_CERT_PEM = _make_test_rsa_bundle()


def _sign_google_id_token(payload: dict, kid: str = "test-kid", priv_key=None) -> str:
    signer = priv_key or _TEST_RSA_PRIV

    def _b64u(raw: bytes) -> str:
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

    header_b64 = _b64u(json.dumps({"alg": "RS256", "typ": "JWT", "kid": kid}).encode("utf-8"))
    payload_b64 = _b64u(json.dumps(payload).encode("utf-8"))
    sig = signer.sign(f"{header_b64}.{payload_b64}".encode("ascii"), padding.PKCS1v15(), hashes.SHA256())
    return f"{header_b64}.{payload_b64}.{_b64u(sig)}"


def _create_google_session_headers(
    email: str = "learner@gmail.com",
    role: str = "learner",
    google_sub: str | None = None,
    full_name: str = "SkillVolt Learner",
) -> tuple[dict, User]:
    """Create a real Google-linked User + AuthSession in DB for feature tests."""
    db = SessionLocal()
    now = dt.datetime.now(dt.timezone.utc)
    sub = google_sub or f"sub-{email}"
    user = db.query(User).filter(User.google_sub == sub).first()
    if user is None:
        user = User(
            google_sub=sub,
            email=email,
            full_name=full_name,
            role=role,
            is_active=True,
            last_login_at=now,
        )
        db.add(user)
        db.flush()
        db.add(UserPreference(user_id=user.id))
    auth_sess = AuthSession(
        user_id=user.id,
        csrf_token_hash=hash_token("test-csrf"),
        created_at=now,
        last_seen_at=now,
        expires_at=now + dt.timedelta(days=1),
    )
    db.add(auth_sess)
    db.commit()
    db.refresh(user)
    token = create_access_token(subject=user.id, role=user.role, jti=auth_sess.id)
    db.close()
    return {"Authorization": f"Bearer {token}"}, user


@pytest.fixture(autouse=True)
def clean_db_and_limits():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    rate_limiter.reset()
    _invalidate_cache()
    teaching_engine.primary = None
    yield
    rate_limiter.reset()
    _invalidate_cache()
    teaching_engine.primary = None


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_languages(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    langs = client.get("/api/v1/languages")
    assert langs.status_code == 200
    codes = {item["code"]: item for item in langs.json()["languages"]}
    assert codes["en"]["is_active"] is True
    assert codes["am"]["is_active"] is True
    assert codes["om"]["is_active"] is True
    assert codes["ti"]["is_active"] is True
    assert codes["so"]["is_active"] is True
    assert codes["sid"]["is_active"] is True
    assert codes["om"]["voice_supported"] is False


def test_tc02_english_question(client: TestClient):
    headers, _u = _create_google_session_headers("tc02@gmail.com")
    res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={
            "message": "What is an IP address?",
            "explanation_language": "en",
            "learning_level": "beginner",
            "technical_term_mode": "mixed",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["language"] == "en"
    assert "IP address" in data["answer"]
    assert len(data["examples"]) >= 1
    assert len(data["suggested_follow_up"]) >= 1


def test_tc03_amharic_question(client: TestClient):
    headers, _u = _create_google_session_headers("tc03@gmail.com")
    res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={
            "message": "What is a firewall?",
            "explanation_language": "am",
            "learning_level": "beginner",
            "technical_term_mode": "mixed",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["language"] == "am"
    assert "Firewall" in data["answer"]
    # Contains Ethiopic script characters
    assert any("\u1200" <= ch <= "\u137f" for ch in data["answer"])


def test_tc04_and_tc05_simplify_and_followup_context(client: TestClient):
    headers, _u = _create_google_session_headers("tc04@gmail.com")
    res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={
            "message": "Explain this even more simply",
            "explanation_language": "en",
            "learning_level": "beginner",
            "action": "simplify",
            "history": [
                {"sender": "user", "content": "What is an IP address?"},
                {"sender": "assistant", "content": "An IP address identifies a device on a network."},
            ],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert "IP address" in data["answer"]


def test_tc08_and_tc09_empty_message_and_invalid_request(client: TestClient):
    headers, _u = _create_google_session_headers("tc08@gmail.com")
    empty_res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "   ", "explanation_language": "en"},
    )
    assert empty_res.status_code == 422

    invalid_res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "What is DNS?", "learning_level": "invalid-level"},
    )
    assert invalid_res.status_code == 422


def test_tc10_and_tc11_image_upload_valid_and_invalid(client: TestClient):
    headers, _u = _create_google_session_headers("tc10@gmail.com")
    # Valid minimal PNG signature
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    ok_res = client.post(
        "/api/v1/assistant/image",
        headers=headers,
        files={"image": ("screenshot.png", png_bytes, "image/png")},
        data={"question": "What does this error mean?", "explanation_language": "en"},
    )
    assert ok_res.status_code == 200
    assert "validated" in ok_res.json()["answer"].lower()

    # Invalid file disguised as PNG
    bad_res = client.post(
        "/api/v1/assistant/image",
        headers=headers,
        files={"image": ("malware.exe", b"MZ\x90\x00", "image/png")},
        data={"question": "Explain"},
    )
    assert bad_res.status_code == 400


def test_tc12_disconnected_ai_provider_handled_gracefully(client: TestClient):
    class FailingProvider(AIProvider):
        async def generate(self, req: TeachingRequest):
            raise ConnectionError("Simulated AI provider outage")

    headers, _u = _create_google_session_headers("tc12@gmail.com")
    teaching_engine.primary = FailingProvider()
    res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "What is a firewall?", "explanation_language": "en"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["provider_error"] is not None
    assert "ConnectionError" in data["provider_error"]
    assert "firewall" in data["answer"].lower()


def test_fr15_off_topic_scope_enforcement(client: TestClient):
    headers, _u = _create_google_session_headers("fr15@gmail.com")
    res = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={
            "message": "How do I cook pasta for dinner?",
            "explanation_language": "en",
            "learning_level": "beginner",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert "technology" in data["answer"].lower()
    assert len(data["suggested_follow_up"]) >= 1


def test_addis_ai_routing_for_local_language(monkeypatch):
    from app.core.config import Settings

    s = Settings(
        addis_api_key="sk_test_addis",
        gemini_api_key="AIza_test_gemini",
        llm_provider="auto",
    )
    assert s.resolve_llm("am")["provider"] == "addis"
    assert s.resolve_llm("om")["provider"] == "addis"
    assert s.resolve_llm("en")["provider"] == "gemini"

    from app.services.ai_engine import AddisAIProvider
    import httpx

    async def fake_post(self, url, headers=None, json=None):
        assert url.endswith("/chat_generate")
        assert headers["x-api-key"] == "sk_test_addis"
        assert json["target_language"] == "am"
        return httpx.Response(
            200,
            json={
                "response_text": '{"answer": "IP address የመሳሪያ መለያ ቁጥር ነው።", "analogy": "ልክ እንደ ቤት ቁጥር።", "examples": ["192.168.1.1"], "steps": [], "warnings": [], "suggested_follow_up": ["DNS ምንድን ነው?"]}'
            },
            request=httpx.Request("POST", url),
        )

    async def fake_get(self, url, headers=None, params=None):
        return httpx.Response(200, json={"data": []}, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    import asyncio
    provider = AddisAIProvider(api_key="sk_test_addis", base_url="https://api.addisassistant.com/api/v1")
    result = asyncio.run(provider.generate(TeachingRequest(message="IP address ምንድን ነው?", explanation_language="am")))
    assert result.provider_mode == "addis_ai"
    assert "IP address" in result.answer


def test_auth_preferences_conversations_and_learning(client: TestClient):
    headers, _user = _create_google_session_headers("learner@gmail.com", google_sub="sub-learner-1")

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "learner@gmail.com"
    assert me.json()["google_sub"] == "sub-learner-1"

    pref = client.put(
        "/api/v1/users/preferences",
        headers=headers,
        json={
            "language_code": "am",
            "learning_level": "intermediate",
            "technical_term_mode": "mixed",
            "voice_enabled": True,
        },
    )
    assert pref.status_code == 200
    assert pref.json()["language_code"] == "am"

    chat = client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "What is an API?", "explanation_language": "en"},
    )
    assert chat.status_code == 200
    conv_id = chat.json()["conversation_id"]
    assert conv_id is not None

    convs = client.get("/api/v1/conversations", headers=headers)
    assert convs.status_code == 200
    assert len(convs.json()["conversations"]) == 1

    conv_detail = client.get(f"/api/v1/conversations/{conv_id}", headers=headers)
    assert conv_detail.status_code == 200
    assert len(conv_detail.json()["messages"]) == 2

    delete_res = client.delete(f"/api/v1/conversations/{conv_id}", headers=headers)
    assert delete_res.status_code == 204

    topics = client.get("/api/v1/topics", headers=headers)
    assert topics.status_code == 200
    assert len(topics.json()["topics"]) >= 5

    quizzes = client.get("/api/v1/quizzes", headers=headers)
    assert quizzes.status_code == 200
    quiz_id = quizzes.json()["quizzes"][0]["id"]

    attempt = client.post(
        f"/api/v1/quizzes/{quiz_id}/attempts",
        headers=headers,
        json={"submitted_answer": "To identify a device and route data to the right destination"},
    )
    assert attempt.status_code == 200
    assert attempt.json()["correct"] is True
    assert attempt.json()["score"] == 100

    progress = client.post(
        "/api/v1/progress",
        headers=headers,
        json={"topic_id": "internet-networking", "completion_status": "completed"},
    )
    assert progress.status_code == 200

    dashboard = client.get("/api/v1/dashboard", headers=headers)
    assert dashboard.status_code == 200
    dash = dashboard.json()
    assert dash["stats"]["completed_topics"] >= 1
    assert len(dash["recommendations"]) >= 1
    assert dash["stats"]["quiz_attempts"] >= 1


def test_speech_capabilities_and_voice_with_transcript(client: TestClient):
    headers, _u = _create_google_session_headers("voice_cap@gmail.com")
    caps = client.get(
        "/api/v1/assistant/speech-capabilities",
        headers=headers,
        params={"language": "am"},
    )
    assert caps.status_code == 200
    body = caps.json()
    assert body["language"] == "am"
    assert body["fallback"] == "text"
    assert "server_asr_configured" in body

    # Without ASR deps, browser transcript path still works (FR-29)
    voice = client.post(
        "/api/v1/assistant/voice",
        headers=headers,
        data={
            "transcript": "What is an IP address?",
            "explanation_language": "en",
            "learning_level": "beginner",
        },
    )
    assert voice.status_code == 200
    data = voice.json()
    assert data["transcript"] == "What is an IP address?"
    assert "IP address" in data["answer"]
    assert data["asr_provider"] == "browser_transcript"


def test_voice_audio_uses_mocked_ethio_asr(client: TestClient, monkeypatch):
    from app.services import speech_service

    class FakeResult:
        text = "IP address ምንድን ነው?"
        language = "am"
        provider = "ethio_asr:test-model"
        confidence = 0.91

    monkeypatch.setattr(speech_service, "server_asr_supports", lambda _lang: True)
    monkeypatch.setattr(
        speech_service,
        "transcribe_uploaded_audio",
        lambda *_args, **_kwargs: FakeResult(),
    )

    # Import path used by the route
    import app.api.v1.assistant as assistant_api

    monkeypatch.setattr(assistant_api, "server_asr_supports", lambda _lang: True)
    monkeypatch.setattr(
        assistant_api,
        "transcribe_uploaded_audio",
        lambda *_args, **_kwargs: FakeResult(),
    )

    headers, _u = _create_google_session_headers("voice_am@gmail.com")
    wav_header = (
        b"RIFF$\x00\x00\x00WAVEfmt "
        b"\x10\x00\x00\x00\x01\x00\x01\x00"
        b"\x80>\x00\x00\x00}\x00\x00\x02\x00\x10\x00"
        b"data\x00\x00\x00\x00"
    )
    res = client.post(
        "/api/v1/assistant/voice",
        headers=headers,
        files={"audio": ("clip.wav", wav_header, "audio/wav")},
        data={
            "explanation_language": "am",
            "learning_level": "beginner",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["transcript"] == "IP address ምንድን ነው?"
    assert data["asr_provider"] == "ethio_asr:test-model"
    assert data["language"] == "am"


def test_admin_panel_and_language_toggle(client: TestClient):
    headers, _admin = _create_google_session_headers("admin@gmail.com", role="admin")

    monitoring = client.get("/api/v1/admin/monitoring", headers=headers)
    assert monitoring.status_code == 200
    assert "counts" in monitoring.json()

    users = client.get("/api/v1/admin/users", headers=headers)
    assert users.status_code == 200
    assert any(u["email"] == "admin@gmail.com" for u in users.json()["users"])

    lang_update = client.patch(
        "/api/v1/admin/languages/om",
        headers=headers,
        json={"is_active": True},
    )
    assert lang_update.status_code == 200
    assert lang_update.json()["is_active"] is True

    langs = client.get("/api/v1/languages")
    codes = {item["code"]: item for item in langs.json()["languages"]}
    assert codes["om"]["is_active"] is True

    resource = client.post(
        "/api/v1/admin/resources",
        headers=headers,
        json={
            "topic_id": "computer-fundamentals",
            "title": "Extra Literacy Guide",
            "source_url": "https://example.com/literacy",
        },
    )
    assert resource.status_code == 201

    learner_headers, _learner2 = _create_google_session_headers("learner2@gmail.com", role="learner")
    blocked = client.get("/api/v1/admin/monitoring", headers=learner_headers)
    assert blocked.status_code == 403


def test_vision_timeout_and_provider_fallback(monkeypatch):
    import asyncio
    import httpx
    from app.core.config import Settings
    from app.services import vision_service

    s = Settings(
        llm_provider="gemini",
        gemini_api_key="AIza_test_key",
        gemini_model="gemini-3.8-flash",
        openrouter_api_key="sk-or-test-key",
        vision_model="google/gemini-3.5-flash-lite",
        llm_timeout_seconds=12.0,
    )
    monkeypatch.setattr(vision_service, "get_settings", lambda: s)

    seen_calls = []

    async def fake_post(self, url, headers=None, json=None):
        req = httpx.Request("POST", url)
        # Native Gemini endpoint uses /models/{model}:generateContent and inlineData
        if ":generateContent" in url:
            model = url.split("/models/")[1].split(":")[0]
            seen_calls.append((url, model))
            if model == "gemini-3.8-flash":
                assert json["generationConfig"]["thinkingConfig"]["thinkingLevel"] == "low"
                assert json["contents"][0]["parts"][1]["inlineData"]["mimeType"] == "image/jpeg"
                raise httpx.ReadTimeout("timed out", request=req)
            if model == "gemini-3.6-flash":
                return httpx.Response(
                    200,
                    json={
                        "candidates": [
                            {
                                "content": {
                                    "parts": [
                                        {"thought": True, "text": "internal thought"},
                                        {
                                            "text": '{"answer": "This is a network error dialog.", "visible_elements": ["Retry button"], "steps": ["Check Wi-Fi"], "suggested_follow_up": ["What is DNS?"]}'
                                        },
                                    ]
                                }
                            }
                        ]
                    },
                    request=req,
                )
            return httpx.Response(404, json={"error": {"message": "Model not found"}}, request=req)

        model = json["model"]
        seen_calls.append((url, model))
        return httpx.Response(404, json={"error": {"message": "Model not found"}}, request=req)

    async def fake_get(self, url, headers=None, params=None):
        return httpx.Response(200, json={"data": []}, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    result = asyncio.run(
        vision_service.analyze_tech_image(
            image_bytes=b"\xff\xd8\xff\xe0\x00\x10JFIF",
            mime_type="image/jpeg",
            question="Explain this screenshot",
            language_code="en",
        )
    )
    assert result["provider_mode"] == "external_vision_gemini"
    assert "network error dialog" in result["answer"].lower()
    assert seen_calls[0][1] == "gemini-3.8-flash"
    assert seen_calls[1][1] == "gemini-3.6-flash"


def test_speech_text_preprocessing_cases():
    from app.services.speech_text import prepare_text_for_speech

    assert prepare_text_for_speech("**Important:** ⭐ Practice every day.", "en") == "Important. Practice every day."
    assert prepare_text_for_speech("# Introduction to Cybersecurity", "en") == "Introduction to Cybersecurity."
    assert prepare_text_for_speech("- First point\n- Second point", "en") == "First point. Second point."
    assert prepare_text_for_speech("The result is 5 * 4 = 20.", "en") == "The result is five times four equals twenty."
    assert prepare_text_for_speech("---", "en") == ""

    # Links, URLs, and abbreviations preserved cleanly
    assert prepare_text_for_speech(
        "Read [the guide](https://web.dev/learn) or visit https://web.dev/docs about IP and DNS.", "en"
    ) == "Read the guide or visit web.dev about IP and DNS."

    # Non-math dates, IPs, hyphenated words preserved
    assert prepare_text_for_speech("Use step-by-step setup on 192.168.1.1 before 2026-11-30.", "en") == (
        "Use step-by-step setup on 192.168.1.1 before 2026-11-30."
    )

    # Tables converted into spoken sentences without pipes or separator rows
    table_md = "| Protocol | Port |\n| --- | --- |\n| HTTP | 80 |\n| HTTPS | 443 |"
    assert prepare_text_for_speech(table_md, "en") == "Protocol: HTTP, Port: 80. Protocol: HTTPS, Port: 443."

    # Code-aware reading preserves identifiers and explains operators without backticks
    code_md = "Run `git push`:\n```python\nx = 10\nif x != 0:\n    total = x + 5\n```"
    spoken_code = prepare_text_for_speech(code_md, "en")
    assert "`" not in spoken_code
    assert "Code example in python:" in spoken_code
    assert "x equals 10" in spoken_code
    assert "x is not equal to 0" in spoken_code
    assert "total equals x plus 5" in spoken_code

    # Mathematical formulas (LaTeX + powers + percentages)
    assert prepare_text_for_speech("Compute $2^3 = 8$ and \\frac{3}{4} at 50%.", "en") == (
        "Compute two cubed equals eight and three over four at 50 percent."
    )

    # Multi-language support: Amharic, Afaan Oromo, Tigrinya, Sidama
    am_out = prepare_text_for_speech("**አስፈላጊ:** ⭐ በየቀኑ ይለማመዱ።\n- አንደኛ ነጥብ\n- ሁለት * ሶስት", "am")
    assert "*" not in am_out and "⭐" not in am_out
    assert am_out.startswith("አስፈላጊ።")
    assert "አንደኛ ነጥብ።" in am_out

    om_out = prepare_text_for_speech("# Seensa\n- Qabxii jalqabaa\n5 * 4 = 20", "om")
    assert "#" not in om_out
    assert "baay'isuu" in om_out and "walqixa" in om_out

    ti_out = prepare_text_for_speech("# መእተዊ\n⭐ 5 * 4 = 20", "ti")
    assert "#" not in ti_out and "⭐" not in ti_out
    assert "ምርባሕ" in ti_out and "ማዕረ እዩ" in ti_out

    sid_out = prepare_text_for_speech("# Hanqina\n- 5 + 3 = 8", "sid")
    assert "#" not in sid_out
    assert "ledote" in sid_out and "taalote" in sid_out

    # Idempotent preprocessing
    for sample, lang in [(table_md, "en"), (code_md, "en"), (am_out, "am")]:
        once = prepare_text_for_speech(sample, lang)
        assert prepare_text_for_speech(once, lang) == once


def test_tts_endpoint_cleans_markdown_before_synthesis(client: TestClient, monkeypatch):
    from app.services import speech_service

    captured = {}

    async def fake_addis_tts(clean_text: str, lang_norm: str):
        captured["text"] = clean_text
        captured["lang"] = lang_norm
        return b"ID3FAKEAUDIO" + b"\x00" * 120, "audio/mpeg", None

    monkeypatch.setattr(speech_service, "_synthesize_with_addis_tts", fake_addis_tts)

    headers, _u = _create_google_session_headers("tts@gmail.com")
    raw_lesson = "# 🔐 **Important:** ⭐\n- First point\n- `5 * 4 = 20`\n---"
    res = client.post(
        "/api/v1/assistant/tts",
        headers=headers,
        json={"text": raw_lesson, "language": "am"},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("audio/mpeg")
    assert "#" not in captured["text"]
    assert "*" not in captured["text"]
    assert "`" not in captured["text"]
    assert "⭐" not in captured["text"]
    assert "---" not in captured["text"]
    assert "First point." in captured["text"]


def test_amharic_llm_json_parsing_handles_wrappers_and_malformed_json():
    from app.services.ai_engine import TeachingRequest, _parse_llm_json
    from app.services.vision_service import _parse_json_or_wrap

    req = TeachingRequest(message="IP address ምንድን ነው?", explanation_language="am")

    # 1. Text preamble + code fence around JSON (common from Addis AI)
    wrapped = (
        "እነሆ መልሱ:\n```json\n"
        '{"answer": "IP address የመሳሪያ መለያ ቁጥር ነው።", "analogy": "ልክ እንደ ቤት አድራሻ።", "steps": ["ደረጃ 1", ],}\n'
        "```\nተጨማሪ ጥያቄ ካለ ይጠይቁ።"
    )
    parsed = _parse_llm_json(wrapped, req, "addis_ai")
    assert not parsed.answer.lstrip().startswith("{")
    assert parsed.answer == "IP address የመሳሪያ መለያ ቁጥር ነው።"
    assert parsed.analogy == "ልክ እንደ ቤት አድራሻ።"
    assert parsed.steps == ["ደረጃ 1"]

    # 2. Unescaped inner quotes + truncated JSON without closing brace
    malformed = (
        '{\n  "answer": "ይህ "IP address" ማለት የኔትወርክ አድራሻ ነው።",\n'
        '  "analogy": "ልክ እንደ ስልክ ቁጥር።",\n'
        '  "examples": ["192.168.1.1"],'
    )
    parsed_bad = _parse_llm_json(malformed, req, "addis_ai")
    assert not parsed_bad.answer.lstrip().startswith("{")
    assert '"IP address"' in parsed_bad.answer
    assert parsed_bad.analogy == "ልክ እንደ ስልክ ቁጥር።"
    assert parsed_bad.examples == ["192.168.1.1"]

    # 3. Double-nested JSON inside "answer" + vision wrapper
    nested = '{"answer": "{\\"answer\\": \\"የስክሪንሾት ማብራሪያ።\\", \\"steps\\": [\\"ቀጥል\\"]}"}'
    vision_parsed = _parse_json_or_wrap(nested, "am", "beginner")
    assert vision_parsed["answer"] == "የስክሪንሾት ማብራሪያ።"
    assert vision_parsed["steps"] == ["ቀጥል"]


def test_speech_capabilities_report_verified_voices(monkeypatch):
    from app.core.config import Settings
    from app.services import speech_service

    with_addis = Settings(addis_api_key="sk_addis_test")
    monkeypatch.setattr(speech_service, "get_settings", lambda: with_addis)
    expected = {
        "en": ("edge_tts", "en-US-AvaNeural"),
        "am": ("addis_ai", "am-dibora"),
        "om": ("addis_ai", "om-hawi"),
        "ti": ("addis_ai", "ti-yemane"),
        "sid": ("addis_ai", "sid-tigist"),
    }
    for code, (exp_provider, exp_voice) in expected.items():
        caps = speech_service.get_speech_capabilities(code)
        assert caps["tts_provider"] == exp_provider
        assert caps["tts_voice_id"] == exp_voice
        assert caps["native_voice_supported"] is True

    # Without ADDIS_API_KEY, English & Amharic still have Edge TTS native voices
    without_addis = Settings(addis_api_key="")
    monkeypatch.setattr(speech_service, "get_settings", lambda: without_addis)
    am_caps = speech_service.get_speech_capabilities("am")
    assert am_caps["tts_provider"] == "edge_tts"
    assert am_caps["tts_voice_id"] == "am-ET-MekdesNeural"
    en_caps = speech_service.get_speech_capabilities("en")
    assert en_caps["tts_provider"] in {"edge_tts", "browser_web_speech_api"}
    assert "en" in (en_caps["tts_voice_id"] or "").lower()


def test_multilingual_pronunciation_dataset_and_chunked_tts(monkeypatch):
    import asyncio
    import json as pyjson
    import httpx
    from app.core.config import Settings
    from app.services import speech_service
    from app.services.speech_text import prepare_text_for_speech

    dataset_path = Path(__file__).resolve().parent / "pronunciation_dataset.json"
    dataset = pyjson.loads(dataset_path.read_text(encoding="utf-8"))

    # Verify every sample across all 5 languages cleans without Markdown/emoji leaks
    for code, lang_info in dataset["languages"].items():
        for sample in lang_info["samples"]:
            cleaned = prepare_text_for_speech(sample["text"], code)
            assert cleaned
            for bad_sym in ("**", "⭐", "```"):
                assert bad_sym not in cleaned
            if code == "om" and "Har'a" in sample["text"]:
                assert "Har'a" in cleaned  # Oromo hudhaa apostrophe preserved
            if code in {"am", "ti"}:
                assert any("\u1200" <= ch <= "\u137f" for ch in cleaned)  # Ethiopic script preserved

    # Verify long paragraph splitting preserves sentence boundaries and joins MP3 frames cleanly
    long_text = dataset["languages"]["am"]["samples"][5]["text"] + " " + dataset["languages"]["am"]["samples"][5]["text"]
    chunks = speech_service._split_tts_chunks(long_text, max_chars=220, max_chunks=5)
    assert len(chunks) >= 2
    assert all(len(c) <= 220 for c in chunks)

    fake_id3 = b"ID3\x04\x00\x00\x00\x00\x00\x05EXTRA" + b"\xff\xf3\x64\xc4" + b"\x00" * 120
    joined = speech_service._join_mp3_chunks([fake_id3, fake_id3])
    assert joined.count(b"ID3") == 1

    # Mock Addis AI TTS to verify language-specific voice selection and fallback to ti-berhane on 422
    monkeypatch.setattr(speech_service, "get_settings", lambda: Settings(addis_api_key="sk_addis_test"))
    seen_voices = []

    async def fake_post(self, url, headers=None, json=None):
        req = httpx.Request("POST", url)
        vid = json.get("voice_id")
        seen_voices.append((json.get("language"), vid))
        if vid == "ti-yemane":
            return httpx.Response(422, json={"error": {"message": "unavailable"}}, request=req)
        return httpx.Response(200, content=b"\xff\xf3\x64\xc4" + b"\x11" * 150, request=req)

    async def fake_get(self, url, headers=None, params=None):
        return httpx.Response(200, json={"data": []}, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    for lang in ("am", "om", "ti", "sid"):
        audio, mime = asyncio.run(
            speech_service.synthesize_speech(dataset["languages"][lang]["samples"][1]["text"], lang)
        )
        assert mime == "audio/mpeg"
        assert len(audio) > 100

    assert ("am", "am-dibora") in seen_voices
    assert ("om", "om-hawi") in seen_voices
    assert ("ti", "ti-yemane") in seen_voices
    assert ("ti", "ti-berhane") in seen_voices
    assert ("sid", "sid-tigist") in seen_voices


def test_ethiopic_romanization_only_for_local_mms_fallback():
    from app.services.speech_service import _ethiopic_to_roman_for_mms, _prepare_mms_input

    class DummyTokenizer:
        def get_vocab(self):
            return {ch: idx for idx, ch in enumerate(" abcdefghijklmnopqrstuvwxyz'-_")}

    roman = _ethiopic_to_roman_for_mms("ሰላም። ኢንተርኔት!")
    assert "selam" in roman
    assert not any("\u1200" <= ch <= "\u137f" for ch in roman)
    prepared = _prepare_mms_input("ሰላም። 2026!", "am", DummyTokenizer())
    assert prepared == "selam"







def test_analytics_rbac_authorization(client: TestClient):
    endpoints = [
        "/api/v1/admin/analytics/overview",
        "/api/v1/admin/analytics/users",
        "/api/v1/admin/analytics/activity",
        "/api/v1/admin/analytics/export",
    ]
    for url in endpoints:
        assert client.get(url).status_code == 401

    learner_headers, me_user = _create_google_session_headers("learner_rbac@gmail.com", role="learner")
    for url in endpoints + [f"/api/v1/admin/analytics/users/{me_user.id}"]:
        assert client.get(url, headers=learner_headers).status_code == 403

    admin_headers, _admin = _create_google_session_headers("admin_rbac@gmail.com", role="admin")
    for url in endpoints:
        assert client.get(url, headers=admin_headers).status_code == 200


def test_analytics_session_deduplication_inactivity_and_logout(client: TestClient):
    from datetime import datetime, timedelta, timezone
    from app.db.database import SessionLocal
    from app.db.models import UserSession

    auth_headers, me_user = _create_google_session_headers("sessions_user@gmail.com", role="learner")
    user_id = me_user.id
    shared_sid = "multi-tab-session-001"
    headers = {**auth_headers, "X-Session-Id": shared_sid}

    hb1 = client.post(
        "/api/v1/analytics/session/heartbeat",
        headers=headers,
        json={"session_id": shared_sid, "language_code": "am"},
    )
    assert hb1.status_code == 200
    assert hb1.json()["session_id"] == shared_sid

    ev1 = client.post(
        "/api/v1/analytics/events",
        headers=headers,
        json={"event_type": "CourseOpened", "feature_name": "topics", "language_code": "am"},
    )
    assert ev1.status_code == 201
    assert ev1.json()["session_id"] == shared_sid

    # Simulate 2 minutes elapsed while active -> reuses same session row across tabs
    db = SessionLocal()
    sess = db.query(UserSession).filter(UserSession.id == shared_sid).first()
    assert sess is not None
    now_utc = datetime.now(timezone.utc)
    sess.started_at = now_utc - timedelta(seconds=120)
    sess.last_active_at = now_utc - timedelta(seconds=60)
    db.commit()
    db.close()

    hb2 = client.post(
        "/api/v1/analytics/session/heartbeat",
        headers=headers,
        json={"session_id": shared_sid, "language_code": "am"},
    )
    assert hb2.status_code == 200
    assert hb2.json()["session_id"] == shared_sid
    assert hb2.json()["duration_seconds"] >= 115

    db = SessionLocal()
    assert db.query(UserSession).filter(UserSession.user_id == user_id, UserSession.id == shared_sid).count() == 1
    # Simulate > 30 min idle gap -> closes old session at last_active_at and starts a new one
    sess = db.query(UserSession).filter(UserSession.id == shared_sid).first()
    sess.started_at = now_utc - timedelta(minutes=60)
    sess.last_active_at = now_utc - timedelta(minutes=40)
    db.commit()
    db.close()

    hb3 = client.post(
        "/api/v1/analytics/session/heartbeat",
        headers=headers,
        json={"session_id": shared_sid, "language_code": "en"},
    )
    assert hb3.status_code == 200
    new_sid = hb3.json()["session_id"]
    assert new_sid != shared_sid

    db = SessionLocal()
    old_sess = db.query(UserSession).filter(UserSession.id == shared_sid).first()
    assert old_sess.is_active is False
    assert old_sess.ended_at is not None
    assert 1190 <= old_sess.duration_seconds <= 1210
    db.close()

    logout = client.post(
        "/api/v1/auth/logout",
        headers={**auth_headers, "X-Session-Id": new_sid},
    )
    assert logout.status_code == 200

    db = SessionLocal()
    closed_new = db.query(UserSession).filter(UserSession.id == new_sid).first()
    assert closed_new.is_active is False
    assert closed_new.ended_at is not None
    db.close()


def test_analytics_metrics_cohorts_features_languages_and_privacy(client: TestClient):
    from datetime import datetime, timedelta, timezone
    from app.core.security import hash_password
    from app.db.database import SessionLocal
    from app.db.models import AnalyticsEvent, User, UserPreference, UserSession
    from app.services.analytics_service import _get_app_tz, _invalidate_cache

    now_utc = datetime.now(timezone.utc)
    db = SessionLocal()

    admin = User(
        google_sub="sub-analytics-admin",
        email="analytics_admin@skillvolt.et",
        password_hash=hash_password("adminpassword123"),
        role="admin",
        is_active=True,
        created_at=now_utc,
    )
    returning_user = User(
        google_sub="sub-returning",
        email="returning@skillvolt.et",
        password_hash=hash_password("securepassword123"),
        role="learner",
        is_active=True,
        created_at=now_utc - timedelta(days=40),
    )
    week_user = User(
        email="week_only@skillvolt.et",
        password_hash=hash_password("securepassword123"),
        role="learner",
        is_active=True,
        created_at=now_utc - timedelta(days=4),
    )
    month_user = User(
        email="month_only@skillvolt.et",
        password_hash=hash_password("securepassword123"),
        role="learner",
        is_active=True,
        created_at=now_utc - timedelta(days=20),
    )
    year_user = User(
        email="year_only@skillvolt.et",
        password_hash=hash_password("securepassword123"),
        role="learner",
        is_active=True,
        created_at=now_utc - timedelta(days=90),
    )
    inactive_user = User(
        email="inactive@skillvolt.et",
        password_hash=hash_password("securepassword123"),
        role="learner",
        is_active=True,
        created_at=now_utc - timedelta(days=50),
    )
    noise_user = User(
        email="refresh_noise@skillvolt.et",
        password_hash=hash_password("securepassword123"),
        role="learner",
        is_active=True,
        created_at=now_utc - timedelta(days=50),
    )

    all_users = [admin, returning_user, week_user, month_user, year_user, inactive_user, noise_user]
    db.add_all(all_users)
    db.flush()

    prefs = [
        (admin.id, "en"),
        (returning_user.id, "am"),
        (week_user.id, "om"),
        (month_user.id, "ti"),
        (year_user.id, "sid"),
        (inactive_user.id, "en"),
        (noise_user.id, "en"),
    ]
    for uid, code in prefs:
        db.add(UserPreference(user_id=uid, language_code=code))

    # Returning user had meaningful activity in the previous weekly window (10 days ago)
    prev_session = UserSession(
        user_id=returning_user.id,
        started_at=now_utc - timedelta(days=10, minutes=10),
        last_active_at=now_utc - timedelta(days=10),
        ended_at=now_utc - timedelta(days=10),
        duration_seconds=600,
        is_active=False,
        language_code="am",
    )
    db.add(prev_session)
    db.flush()

    seeded_events = [
        AnalyticsEvent(
            user_id=returning_user.id,
            session_id=prev_session.id,
            event_type="AITutorUsed",
            feature_name="chat",
            language_code="am",
            created_at=now_utc - timedelta(days=10),
        ),
        AnalyticsEvent(
            user_id=week_user.id,
            event_type="CourseOpened",
            feature_name="topics",
            language_code="om",
            created_at=now_utc - timedelta(days=4),
        ),
        AnalyticsEvent(
            user_id=month_user.id,
            event_type="AITutorUsed",
            feature_name="chat",
            language_code="ti",
            created_at=now_utc - timedelta(days=20),
        ),
        AnalyticsEvent(
            user_id=year_user.id,
            event_type="LessonOpened",
            feature_name="topics",
            language_code="sid",
            created_at=now_utc - timedelta(days=90),
        ),
        # Non-meaningful event should never count towards DAU/WAU/MAU/YAU
        AnalyticsEvent(
            user_id=noise_user.id,
            event_type="LearningSessionStarted",
            feature_name="session",
            language_code="en",
            created_at=now_utc,
        ),
    ]
    db.add_all(seeded_events)
    db.commit()
    returning_id = returning_user.id
    db.close()
    _invalidate_cache()

    # Admin session active today (#1)
    admin_headers, admin_obj = _create_google_session_headers(
        "analytics_admin@skillvolt.et", role="admin", google_sub="sub-analytics-admin"
    )
    assert client.post(
        "/api/v1/analytics/events",
        headers=admin_headers,
        json={"event_type": "CourseOpened", "feature_name": "courses", "language_code": "en"},
    ).status_code == 201
    # Returning learner session active today (#2) and executes real platform actions
    ret_base_headers, _ret_obj = _create_google_session_headers(
        "returning@skillvolt.et", role="learner", google_sub="sub-returning"
    )
    ret_sid = "returning-live-session"
    ret_headers = {
        **ret_base_headers,
        "X-Session-Id": ret_sid,
    }
    assert client.get("/api/v1/dashboard", headers=ret_headers).status_code == 200

    assert client.post(
        "/api/v1/assistant/chat",
        headers=ret_headers,
        json={
            "message": "Private learner question about passwords",
            "explanation_language": "am",
            "learning_level": "beginner",
            "technical_term_mode": "mixed",
        },
    ).status_code == 200

    assert client.post(
        "/api/v1/assistant/voice",
        headers=ret_headers,
        data={
            "transcript": "Explain phishing simply",
            "explanation_language": "ti",
            "learning_level": "beginner",
            "technical_term_mode": "mixed",
        },
    ).status_code == 200

    # Client-side events with sensitive metadata that MUST be sanitized
    assert client.post(
        "/api/v1/analytics/events",
        headers=ret_headers,
        json={
            "event_type": "TextToSpeechUsed",
            "feature_name": "voice_tts",
            "language_code": "sid",
            "metadata": {"topic": "networking", "password": "MUST_NOT_APPEAR", "content": "SECRET_PROMPT"},
        },
    ).status_code == 201

    assert client.put(
        "/api/v1/users/preferences",
        headers=ret_headers,
        json={"language_code": "om", "learning_level": "intermediate", "technical_term_mode": "mixed"},
    ).status_code == 200

    quizzes = client.get("/api/v1/quizzes", headers=ret_headers).json()["quizzes"]
    quiz_id = quizzes[0]["id"]
    assert client.post(
        f"/api/v1/quizzes/{quiz_id}/attempts",
        headers=ret_headers,
        json={"submitted_answer": "To identify a device and route data to the right destination"},
    ).status_code == 200
    assert client.post(
        f"/api/v1/quizzes/{quiz_id}/attempts",
        headers=ret_headers,
        json={"submitted_answer": "Wrong answer"},
    ).status_code == 200
    assert client.post(
        "/api/v1/progress",
        headers=ret_headers,
        json={"topic_id": "computer-fundamentals", "completion_status": "completed"},
    ).status_code == 200

    # Weekly overview check
    weekly = client.get("/api/v1/admin/analytics/overview", params={"period": "weekly"}, headers=admin_headers)
    assert weekly.status_code == 200
    data = weekly.json()
    assert data["timezone"] == "Africa/Addis_Ababa"
    assert data["active_user_summary"] == {"dau": 2, "wau": 3, "mau": 4, "yau": 5}
    assert data["current"]["total_registered_users"] == 7
    assert data["current"]["active_users"] == 3
    assert data["current"]["inactive_users"] == 4
    assert data["current"]["returning_users"] >= 1
    assert data["retention"]["previous_active_users"] == 1
    assert data["retention"]["retained_users"] == 1
    assert data["retention"]["retention_rate"] == 100.0
    assert data["retention"]["churn_rate"] == 0.0
    assert data["current"]["ai_requests"] >= 2
    assert data["current"]["quiz_attempts"] == 2
    assert data["current"]["quiz_completions"] == 1
    assert data["current"]["quiz_completion_rate"] == 50.0
    assert data["current"]["lessons_completed"] == 1
    assert data["current"]["tts_usage"] >= 1
    assert data["current"]["stt_usage"] >= 1
    assert data["current"]["voice_interactions"] >= 2
    assert len(data["trends"]) == 8

    lang_dist = {item["code"]: item for item in data["language_distribution"]}
    for required_lang in ("en", "am", "om", "ti", "sid"):
        assert required_lang in lang_dist
        assert lang_dist[required_lang]["event_count"] >= 1 or lang_dist[required_lang]["preference_count"] >= 1
        assert lang_dist["am"]["event_count"] >= 1
        assert lang_dist["ti"]["event_count"] >= 1
        assert lang_dist["sid"]["event_count"] >= 1
        assert lang_dist["om"]["event_count"] >= 1

    # Daily, monthly, yearly, and custom periods
    for p in ("daily", "monthly", "yearly"):
        r = client.get("/api/v1/admin/analytics/overview", params={"period": p}, headers=admin_headers)
        assert r.status_code == 200
        assert r.json()["period"] == p

    today_str = now_utc.astimezone(_get_app_tz()).strftime("%Y-%m-%d")
    custom = client.get(
        "/api/v1/admin/analytics/overview",
        params={"period": "custom", "start_date": today_str, "end_date": today_str},
        headers=admin_headers,
    )
    assert custom.status_code == 200
    assert custom.json()["period"] == "custom"
    assert custom.json()["current"]["active_users"] == 2
    assert client.get(
        "/api/v1/admin/analytics/overview", params={"period": "custom"}, headers=admin_headers
    ).status_code == 400

    # User-level analytics + privacy guarantees
    users_res = client.get(
        "/api/v1/admin/analytics/users", params={"search": "returning"}, headers=admin_headers
    )
    assert users_res.status_code == 200
    assert users_res.json()["total"] == 1
    row = users_res.json()["users"][0]
    assert row["user_id"] == returning_id
    assert row["quiz_attempts"] == 2
    assert row["quiz_completions"] == 1
    assert row["lessons_completed"] == 1
    assert row["ai_feature_usage"] >= 2
    assert row["preferred_language"] == "om"

    detail_res = client.get(f"/api/v1/admin/analytics/users/{returning_id}", headers=admin_headers)
    assert detail_res.status_code == 200
    detail_text = detail_res.text
    for forbidden in ("MUST_NOT_APPEAR", "SECRET_PROMPT", "Private learner question", "password_hash", "access_token"):
        assert forbidden not in detail_text
    assert "networking" in detail_text

    # Paginated activity timeline with filter
    act_res = client.get(
        "/api/v1/admin/analytics/activity",
        params={"page": 1, "page_size": 1, "event_type": "QuizAttempted", "period": "daily"},
        headers=admin_headers,
    )
    assert act_res.status_code == 200
    assert act_res.json()["total"] == 2
    assert len(act_res.json()["items"]) == 1
    assert act_res.json()["items"][0]["event_type"] == "QuizAttempted"

    # CSV Export
    csv_res = client.get(
        "/api/v1/admin/analytics/export", params={"period": "weekly"}, headers=admin_headers
    )
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "skillvolt-analytics-weekly.csv" in csv_res.headers["content-disposition"]
    assert "DAU" in csv_res.text and "returning@skillvolt.et" in csv_res.text


def test_contact_info_configuration_and_validation(client: TestClient, monkeypatch):
    from app.api.v1 import contact as contact_api
    from app.core.config import Settings

    # Default when unconfigured: no invented contact details and no secrets exposed
    monkeypatch.setattr(
        contact_api,
        "get_settings",
        lambda: Settings(
            contact_email="",
            contact_phone="",
            contact_location="",
            social_github="",
            social_linkedin="",
            social_x="",
            social_youtube="",
        ),
    )
    default_info = client.get("/api/v1/contact/info")
    assert default_info.status_code == 200
    body = default_info.json()
    assert body == {"email": None, "phone": None, "location": None, "social_links": []}
    assert "secret" not in default_info.text.lower()

    # Configured public contact info + unsafe URL filtering
    monkeypatch.setattr(
        contact_api,
        "get_settings",
        lambda: Settings(
            contact_email="support@skillvolt.et",
            contact_phone="+251-11-000-0000",
            contact_location="Addis Ababa, Ethiopia",
            social_github="https://github.com/Abayshemelis/SkillVolt",
            social_x="javascript:alert(1)",
        ),
    )
    cfg_info = client.get("/api/v1/contact/info")
    assert cfg_info.status_code == 200
    cfg_json = cfg_info.json()
    assert cfg_json["email"] == "support@skillvolt.et"
    assert cfg_json["phone"] == "+251-11-000-0000"
    assert cfg_json["location"] == "Addis Ababa, Ethiopia"
    assert cfg_json["social_links"] == [
        {"id": "github", "label": "GitHub", "url": "https://github.com/Abayshemelis/SkillVolt"}
    ]

    # Validation checks on POST /api/v1/contact
    invalid_payloads = [
        {"full_name": "A", "email": "valid@skillvolt.et", "subject": "Hello", "message": "Valid length message here."},
        {"full_name": "Abebe", "email": "invalid-email", "subject": "Hello", "message": "Valid length message here."},
        {"full_name": "Abebe", "email": "valid@skillvolt.et", "subject": "Hi", "message": "Valid length message here."},
        {"full_name": "Abebe", "email": "valid@skillvolt.et", "subject": "Hello", "message": "Too short"},
    ]
    for bad in invalid_payloads:
        res = client.post("/api/v1/contact", json=bad)
        assert res.status_code == 422


def test_contact_submission_persistence_spam_duplicate_and_admin_access(client: TestClient):
    from app.core.security import hash_password
    from app.db.database import SessionLocal
    from app.db.models import ContactMessage, User, UserPreference

    # 1. Public visitor submission without logging in -> saved in DB
    valid_payload = {
        "full_name": "Selamawit Tadesse",
        "email": "selam@example.com",
        "subject": "Support for Tigrinya audio",
        "message": "Could you add more practice quizzes for computer fundamentals?",
        "website": "",
    }
    created = client.post("/api/v1/contact", json=valid_payload)
    assert created.status_code == 201
    created_data = created.json()
    assert created_data["status"] == "new"
    assert "id" in created_data and created_data["id"]

    db = SessionLocal()
    rows = db.query(ContactMessage).all()
    assert len(rows) == 1
    assert rows[0].full_name == "Selamawit Tadesse"
    assert rows[0].email == "selam@example.com"
    assert rows[0].ip_hash is not None
    db.close()

    # 2. Duplicate prevention within 5 minutes
    dup = client.post("/api/v1/contact", json=valid_payload)
    assert dup.status_code == 409

    # 3. Honeypot bot submission rejected and not stored
    bot = client.post(
        "/api/v1/contact",
        json={**valid_payload, "subject": "Bot subject", "website": "https://spam.example"},
    )
    assert bot.status_code == 400

    # 4. Excessive links spam rejected and not stored
    link_spam = client.post(
        "/api/v1/contact",
        json={
            "full_name": "Spam Bot",
            "email": "spam@example.com",
            "subject": "Check links",
            "message": "Visit https://a.com https://b.com https://c.com https://d.com right now!",
            "website": "",
        },
    )
    assert link_spam.status_code == 400

    # 5. Rate limit enforcement on repeated submissions (limit = 5/min)
    from app.core.security import rate_limiter

    rate_limiter.reset()
    for idx in range(1, 7):
        res = client.post(
            "/api/v1/contact",
            json={
                "full_name": f"Learner {idx}",
                "email": f"learner{idx}@example.com",
                "subject": f"Topic request {idx}",
                "message": f"Looking for topic {idx} with Amharic examples please.",
                "website": "",
            },
        )
        if idx <= 5:
            assert res.status_code == 201
        else:
            assert res.status_code == 429

    # 6. Admin-only endpoint authorization
    assert client.get("/api/v1/admin/contact-messages").status_code == 401
    learner_headers, _l = _create_google_session_headers("learner_contact@gmail.com", role="learner")
    assert client.get("/api/v1/admin/contact-messages", headers=learner_headers).status_code == 403

    admin_headers, _a = _create_google_session_headers("contact_admin@gmail.com", role="admin")
    admin_list = client.get("/api/v1/admin/contact-messages", headers=admin_headers)
    assert admin_list.status_code == 200
    assert any(m["email"] == "selam@example.com" for m in admin_list.json()["messages"])


def test_public_spa_routes_and_direct_refresh(client: TestClient):
    dist_index = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "index.html"
    if not dist_index.is_file():
        pytest.skip("frontend/dist/index.html not built yet")

    for route in ("/", "/about", "/features", "/contact", "/login", "/topics", "/dashboard", "/learn"):
        res = client.get(route)
        assert res.status_code == 200
        assert "text/html" in res.headers["content-type"]
        assert '<div id="root">' in res.text


def test_mandatory_auth_rejects_unauthenticated_learning_endpoints_and_legacy_passwords(client: TestClient):
    # Legacy password endpoints are permanently disabled
    assert client.post("/api/v1/auth/register", json={"email": "x@y.com", "password": "password123"}).status_code == 410
    assert client.post("/api/v1/auth/login", json={"email": "x@y.com", "password": "password123"}).status_code == 410

    # Public routes stay accessible without logging in
    assert client.get("/health").status_code == 200
    assert client.get("/api/v1/languages").status_code == 200
    assert client.get("/api/v1/contact/info").status_code == 200
    assert client.get("/api/v1/auth/google/config").status_code == 200
    sess = client.get("/api/v1/auth/session")
    assert sess.status_code == 200
    assert sess.json() == {"authenticated": False, "user": None}

    # Every protected endpoint MUST reject unauthenticated requests with 401
    protected_gets = [
        "/api/v1/users/me",
        "/api/v1/users/preferences",
        "/api/v1/assistant/speech-capabilities",
        "/api/v1/topics",
        "/api/v1/quizzes",
        "/api/v1/progress",
        "/api/v1/conversations",
        "/api/v1/dashboard",
        "/api/v1/admin/monitoring",
        "/api/v1/admin/users",
    ]
    for path in protected_gets:
        assert client.get(path).status_code == 401, f"GET {path} allowed unauthenticated access"

    protected_posts = [
        ("/api/v1/assistant/chat", {"json": {"message": "What is DNS?"}}),
        ("/api/v1/assistant/voice", {"data": {"transcript": "What is DNS?"}}),
        ("/api/v1/assistant/tts", {"json": {"text": "Hello", "language": "en"}}),
        ("/api/v1/assistant/feedback", {"json": {"rating": "helpful"}}),
        ("/api/v1/quizzes/quiz-ip-address/attempts", {"json": {"submitted_answer": "test"}}),
        ("/api/v1/progress", {"json": {"topic_id": "computer-fundamentals", "completion_status": "completed"}}),
        ("/api/v1/conversations", {"json": {"title": "Test"}}),
        ("/api/v1/analytics/session/heartbeat", {"json": {"session_id": "s1"}}),
        ("/api/v1/analytics/session/end", {"json": {"session_id": "s1"}}),
        ("/api/v1/analytics/events", {"json": {"event_type": "CourseOpened", "feature_name": "topics"}}),
    ]
    for path, kwargs in protected_posts:
        assert client.post(path, **kwargs).status_code == 401, f"POST {path} allowed unauthenticated access"


def test_google_oauth_pkce_flow_sessions_isolation_csrf_and_revocation(client: TestClient, monkeypatch):
    import hashlib
    import httpx
    from google.oauth2 import id_token as google_id_token
    from app.api.v1 import auth as auth_api
    from app.core.config import Settings
    from app.db.models import QuizAttempt
    from app.services import google_auth

    client_id = "test-google-client.apps.googleusercontent.com"
    client_secret = "test-google-secret-never-exposed"
    test_settings = Settings(
        database_url="sqlite:///./test_skillvolt.db",
        secret_key="test-secret-key-for-google-oauth",
        google_client_id=client_id,
        google_client_secret=client_secret,
        google_redirect_uri="http://localhost:5173/api/v1/auth/google/callback",
        frontend_url="http://localhost:5173",
        admin_email="google-admin@gmail.com",
    )
    monkeypatch.setattr(auth_api, "get_settings", lambda: test_settings)
    from app.api.v1 import deps as deps_api
    monkeypatch.setattr(deps_api, "get_settings", lambda: test_settings)
    monkeypatch.setattr(
        google_id_token,
        "_fetch_certs",
        lambda _req, _url: {"test-kid": _TEST_RSA_CERT_PEM},
    )

    cfg = client.get("/api/v1/auth/google/config")
    assert cfg.status_code == 200
    assert cfg.json() == {"enabled": True, "provider": "google"}
    assert client_secret not in cfg.text

    def run_google_login(
        c: TestClient,
        *,
        sub: str,
        email: str,
        full_name: str,
        picture: str,
        next_target: str = "/topics",
        email_verified: bool = True,
        bad_nonce: str | None = None,
        bad_aud: str | None = None,
        bad_iss: str | None = None,
        expired: bool = False,
        priv_key=None,
        cancel_error: str | None = None,
        tamper_state: bool = False,
    ):
        start = c.get("/api/v1/auth/google/login", params={"next": next_target}, follow_redirects=False)
        assert start.status_code == 302
        auth_url = urlparse(start.headers["location"])
        assert auth_url.netloc == "accounts.google.com"
        q = parse_qs(auth_url.query)
        assert q["client_id"][0] == client_id
        assert q["code_challenge_method"][0] == "S256"
        assert q["scope"][0] == "openid email profile"
        state = q["state"][0]
        nonce = q["nonce"][0]
        challenge = q["code_challenge"][0]

        if cancel_error:
            return c.get(
                "/api/v1/auth/google/callback",
                params={"error": cancel_error, "state": state},
                follow_redirects=False,
            )

        if tamper_state:
            return c.get(
                "/api/v1/auth/google/callback",
                params={"code": "fake-code", "state": "tampered-state"},
                follow_redirects=False,
            )

        now_ts = int(time.time())
        id_tok = _sign_google_id_token(
            {
                "iss": bad_iss or "https://accounts.google.com",
                "aud": bad_aud or client_id,
                "sub": sub,
                "email": email,
                "email_verified": email_verified,
                "name": full_name,
                "picture": picture,
                "nonce": bad_nonce if bad_nonce is not None else nonce,
                "iat": now_ts - 600 if expired else now_ts,
                "exp": now_ts - 60 if expired else now_ts + 300,
            },
            priv_key=priv_key,
        )

        async def fake_post(self, url, data=None, headers=None):
            assert url == google_auth.GOOGLE_TOKEN_ENDPOINT
            assert data["client_id"] == client_id
            assert data["client_secret"] == client_secret
            verifier = data["code_verifier"]
            computed = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode("ascii")
            assert computed == challenge
            return httpx.Response(200, json={"id_token": id_tok}, request=httpx.Request("POST", url))

        monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
        return c.get(
            "/api/v1/auth/google/callback",
            params={"code": f"code-for-{sub}", "state": state},
            follow_redirects=False,
        )

    # 1. Cancelled sign-in creates NO account and sets NO session cookie
    with TestClient(app) as c_cancel:
        cancel_res = run_google_login(
            c_cancel,
            sub="sub-cancel",
            email="cancel@gmail.com",
            full_name="Cancel User",
            picture="https://example.com/p.png",
            cancel_error="access_denied",
        )
        assert cancel_res.status_code == 302
        assert "/login" in cancel_res.headers["location"]
        assert "error=cancelled" in cancel_res.headers["location"]
        assert c_cancel.get("/api/v1/auth/session").json()["authenticated"] is False
        db = SessionLocal()
        assert db.query(User).filter(User.google_sub == "sub-cancel").first() is None
        db.close()

    # 2. Tampered state, wrong nonce, wrong audience, wrong issuer, expired token, wrong signature, unverified email -> ALL rejected
    bad_priv, _ = _make_test_rsa_bundle()
    with TestClient(app) as c_bad:
        for bad_kwargs in (
            {"tamper_state": True},
            {"bad_nonce": "wrong-nonce"},
            {"bad_aud": "other-client.apps.googleusercontent.com"},
            {"bad_iss": "https://evil.example.com"},
            {"expired": True},
            {"priv_key": bad_priv},
            {"email_verified": False},
        ):
            r = run_google_login(
                c_bad,
                sub="sub-bad",
                email="bad@gmail.com",
                full_name="Bad User",
                picture="https://example.com/b.png",
                **bad_kwargs,
            )
            assert r.status_code == 302
            assert "error=" in r.headers["location"]
            assert c_bad.get("/api/v1/auth/session").json()["authenticated"] is False

    # 3. Real User #1 signs in via Google -> redirects to intended /topics, sets HttpOnly + CSRF cookies, persists progress
    with TestClient(app) as c1:
        cb1 = run_google_login(
            c1,
            sub="google-sub-1001",
            email="abebe.bikila@gmail.com",
            full_name="Abebe Bikila",
            picture="https://lh3.googleusercontent.com/a/abebe",
            next_target="/topics",
        )
        assert cb1.status_code == 302
        assert cb1.headers["location"].endswith("/topics")
        assert test_settings.session_cookie_name in cb1.cookies
        assert test_settings.csrf_cookie_name in cb1.cookies
        csrf_1 = c1.cookies.get(test_settings.csrf_cookie_name)
        captured_cookie_1 = c1.cookies.get(test_settings.session_cookie_name)

        # Browser reload restores session cleanly
        sess1 = c1.get("/api/v1/auth/session")
        assert sess1.status_code == 200
        assert sess1.json()["authenticated"] is True
        assert sess1.json()["user"]["google_sub"] == "google-sub-1001"
        assert sess1.json()["user"]["full_name"] == "Abebe Bikila"
        assert sess1.json()["user"]["picture_url"] == "https://lh3.googleusercontent.com/a/abebe"
        user1_id = sess1.json()["user"]["id"]

        # CSRF protection: mutating POST with HttpOnly cookie WITHOUT X-CSRF-Token -> 403
        no_csrf = c1.post("/api/v1/assistant/chat", json={"message": "What is an API?"})
        assert no_csrf.status_code == 403

        # With valid X-CSRF-Token -> creates isolated conversation & progress
        ok_chat = c1.post(
            "/api/v1/assistant/chat",
            headers={"X-CSRF-Token": csrf_1},
            json={"message": "What is an API?"},
        )
        assert ok_chat.status_code == 200
        user1_conv_id = ok_chat.json()["conversation_id"]
        assert c1.post(
            "/api/v1/quizzes/quiz-ip-address/attempts",
            headers={"X-CSRF-Token": csrf_1},
            json={"submitted_answer": "To identify a device and route data to the right destination"},
        ).status_code == 200

        # Returning sign-in with same `sub` (even if email changed!) updates same user, ZERO duplicate accounts
        cb1_again = run_google_login(
            c1,
            sub="google-sub-1001",
            email="abebe.new@gmail.com",
            full_name="Abebe B.",
            picture="https://lh3.googleusercontent.com/a/abebe2",
            next_target="/dashboard",
        )
        assert cb1_again.status_code == 302
        sess1_again = c1.get("/api/v1/auth/session")
        assert sess1_again.json()["user"]["id"] == user1_id
        assert sess1_again.json()["user"]["email"] == "abebe.new@gmail.com"
        csrf_1_new = c1.cookies.get(test_settings.csrf_cookie_name)

        # Returning sign-in does NOT duplicate the new-user registration notification
        from app.db.models import Notification

        db = SessionLocal()
        signup_notifs = (
            db.query(Notification)
            .filter(
                Notification.kind == "user_registered",
                Notification.reference_id == user1_id,
            )
            .count()
        )
        db.close()
        assert signup_notifs == 1

        # Logout revokes session server-side AND invalidates any replayed old cookie
        logout_res = c1.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf_1_new})
        assert logout_res.status_code == 200
        assert c1.get("/api/v1/auth/session").json()["authenticated"] is False
        replay = c1.get(
            "/api/v1/users/me",
            cookies={test_settings.session_cookie_name: captured_cookie_1},
        )
        assert replay.status_code == 401

        # Expired server session cookie is also rejected
        cb_exp = run_google_login(
            c1,
            sub="google-sub-1001",
            email="abebe.new@gmail.com",
            full_name="Abebe B.",
            picture="https://lh3.googleusercontent.com/a/abebe2",
            next_target="/dashboard",
        )
        assert cb_exp.status_code == 302
        db = SessionLocal()
        latest_sess = (
            db.query(AuthSession)
            .filter(AuthSession.user_id == user1_id, AuthSession.revoked_at.is_(None))
            .order_by(AuthSession.created_at.desc())
            .first()
        )
        latest_sess.expires_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=30)
        db.commit()
        db.close()
        assert c1.get("/api/v1/users/me").status_code == 401
        assert c1.get("/api/v1/auth/session").json()["authenticated"] is False

    # 4. Separate Google User #2 signs in -> isolated identity, cannot access User #1's data
    with TestClient(app) as c2:
        cb2 = run_google_login(
            c2,
            sub="google-sub-2002",
            email="tirunesh@gmail.com",
            full_name="Tirunesh Dibaba",
            picture="https://lh3.googleusercontent.com/a/tirunesh",
            next_target="/learn",
        )
        assert cb2.status_code == 302
        sess2 = c2.get("/api/v1/auth/session")
        user2_id = sess2.json()["user"]["id"]
        assert user2_id != user1_id
        assert c2.get(f"/api/v1/conversations/{user1_conv_id}").status_code == 403
        assert c2.get("/api/v1/conversations").json()["conversations"] == []
        dash2 = c2.get("/api/v1/dashboard").json()
        assert dash2["stats"]["quiz_attempts"] == 0

        db = SessionLocal()
        assert db.query(User).filter(User.google_sub == "google-sub-1001").count() == 1
        assert db.query(User).filter(User.google_sub == "google-sub-2002").count() == 1
        assert db.query(QuizAttempt).filter(QuizAttempt.user_id == user1_id).count() == 1
        db.close()

    # 4b. Configured admin_email signs in -> default /dashboard routes to /admin, explicit /learn preserved
    with TestClient(app) as c_adm:
        cb_admin = run_google_login(
            c_adm,
            sub="google-sub-admin-900",
            email="google-admin@gmail.com",
            full_name="Platform Admin",
            picture="https://lh3.googleusercontent.com/a/admin",
            next_target="/dashboard",
        )
        assert cb_admin.status_code == 302
        assert cb_admin.headers["location"].endswith("/admin")
        sess_admin = c_adm.get("/api/v1/auth/session")
        assert sess_admin.status_code == 200
        assert sess_admin.json()["user"]["role"] == "admin"

        cb_admin_learn = run_google_login(
            c_adm,
            sub="google-sub-admin-900",
            email="google-admin@gmail.com",
            full_name="Platform Admin",
            picture="https://lh3.googleusercontent.com/a/admin",
            next_target="/learn",
        )
        assert cb_admin_learn.status_code == 302
        assert cb_admin_learn.headers["location"].endswith("/learn")

    # 5. Production redirect & Secure cookie resolution check
    prod_settings = Settings(
        environment="production",
        google_client_id=client_id,
        google_client_secret=client_secret,
        google_redirect_uri="https://skillvolt.onrender.com/api/v1/auth/google/callback",
        frontend_url="https://skillvolt.onrender.com",
    )
    assert prod_settings.cookie_secure_for_request(False) is True
    assert prod_settings.effective_frontend_url == "https://skillvolt.onrender.com"


def test_database_migration_preserves_legacy_records_and_avoids_email_merging():
    from sqlalchemy import create_engine, inspect, text
    from app.core.config import Settings
    from app.db.database import Base
    from app.db.migrations import run_migrations
    from app.services.google_auth import upsert_google_user

    mig_db_path = Path("test_legacy_migration.db")
    if mig_db_path.exists():
        mig_db_path.unlink()

    mig_engine = create_engine("sqlite:///./test_legacy_migration.db", future=True)
    try:
        # Simulate a legacy pre-Google SkillVolt database (unique email, not-null password_hash, no google_sub)
        with mig_engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE TABLE users (
                        id VARCHAR(36) NOT NULL PRIMARY KEY,
                        email VARCHAR(255) NOT NULL UNIQUE,
                        password_hash VARCHAR(255) NOT NULL,
                        role VARCHAR(50) NOT NULL,
                        is_active BOOLEAN NOT NULL DEFAULT 1,
                        created_at DATETIME NOT NULL
                    )
                    """
                )
            )
            conn.execute(
                text(
                    "INSERT INTO users (id, email, password_hash, role, is_active, created_at) "
                    "VALUES ('legacy-u1', 'shared@gmail.com', 'pbkdf2$hash', 'learner', 1, '2026-01-01 00:00:00')"
                )
            )
            # Also simulate a pre-004 feedback_records table without admin_reply / replied_at
            conn.execute(
                text(
                    """
                    CREATE TABLE feedback_records (
                        id VARCHAR(36) NOT NULL PRIMARY KEY,
                        user_id VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
                        message_id VARCHAR(36),
                        category VARCHAR(40) NOT NULL DEFAULT 'ai_answer',
                        rating VARCHAR(20) NOT NULL,
                        comment TEXT,
                        status VARCHAR(20) NOT NULL DEFAULT 'new',
                        created_at DATETIME NOT NULL
                    )
                    """
                )
            )
            conn.execute(
                text(
                    "INSERT INTO feedback_records (id, user_id, message_id, category, rating, comment, status, created_at) "
                    "VALUES ('legacy-fb-1', 'legacy-u1', NULL, 'suggestion', 'helpful', 'Keep improving!', 'new', '2026-01-02 00:00:00')"
                )
            )
            # Also simulate a pre-005 contact_messages table without admin_reply / replied_at
            conn.execute(
                text(
                    """
                    CREATE TABLE contact_messages (
                        id VARCHAR(36) NOT NULL PRIMARY KEY,
                        user_id VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
                        full_name VARCHAR(120) NOT NULL,
                        email VARCHAR(255) NOT NULL,
                        subject VARCHAR(200) NOT NULL,
                        message TEXT NOT NULL,
                        ip_hash VARCHAR(64),
                        status VARCHAR(20) NOT NULL DEFAULT 'new',
                        created_at DATETIME NOT NULL
                    )
                    """
                )
            )
            conn.execute(
                text(
                    "INSERT INTO contact_messages (id, user_id, full_name, email, subject, message, status, created_at) "
                    "VALUES ('legacy-contact-1', 'legacy-u1', 'Legacy Learner', 'shared@gmail.com', 'Help', 'Need help accessing courses.', 'new', '2026-01-03 00:00:00')"
                )
            )
        Base.metadata.create_all(bind=mig_engine)
        with mig_engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO conversations (id, user_id, title, created_at) "
                    "VALUES ('legacy-conv-1', 'legacy-u1', 'Pre-Google Session', '2026-01-01 00:05:00')"
                )
            )

        run_migrations(mig_engine)
        insp = inspect(mig_engine)
        col_names = {c["name"] for c in insp.get_columns("users")}
        assert {"google_sub", "full_name", "picture_url", "last_login_at"}.issubset(col_names)
        fb_col_names = {c["name"] for c in insp.get_columns("feedback_records")}
        assert {"category", "status", "admin_reply", "replied_at"}.issubset(fb_col_names)
        contact_col_names = {c["name"] for c in insp.get_columns("contact_messages")}
        assert {"admin_reply", "replied_at"}.issubset(contact_col_names)

        # Verify legacy user + conversation preserved AND verified Google user with same email does NOT auto-merge
        from sqlalchemy.orm import sessionmaker

        LocalSess = sessionmaker(bind=mig_engine, autoflush=False, autocommit=False)
        s = LocalSess()
        google_user, created = upsert_google_user(
            s,
            {
                "sub": "google-sub-fresh-999",
                "email": "shared@gmail.com",
                "email_verified": True,
                "full_name": "Real Google Owner",
                "picture_url": "https://lh3.googleusercontent.com/a/real",
            },
            Settings(google_client_id="cid", google_client_secret="sec"),
        )
        s.commit()
        assert created is True
        assert google_user.id != "legacy-u1"
        legacy_row = s.query(User).filter(User.id == "legacy-u1").first()
        assert legacy_row is not None
        assert legacy_row.google_sub is None
        conv_owner = s.execute(text("SELECT user_id FROM conversations WHERE id='legacy-conv-1'")).scalar()
        assert conv_owner == "legacy-u1"
        fb_comment = s.execute(text("SELECT comment FROM feedback_records WHERE id='legacy-fb-1'")).scalar()
        assert fb_comment == "Keep improving!"
        c_subj = s.execute(text("SELECT subject FROM contact_messages WHERE id='legacy-contact-1'")).scalar()
        assert c_subj == "Help"
        s.close()
    finally:
        mig_engine.dispose()
        if mig_db_path.exists():
            mig_db_path.unlink()


def test_admin_contact_inbox_and_feedback_review_workflow(client: TestClient):
    learner_headers, learner_user = _create_google_session_headers(
        "feedback_learner@gmail.com",
        role="learner",
        google_sub="sub-feedback-learner",
        full_name="Hanna Tadesse",
    )
    admin_headers, _admin_user = _create_google_session_headers(
        "inbox_admin@gmail.com",
        role="admin",
        google_sub="sub-inbox-admin",
        full_name="SkillVolt Admin",
    )

    # 1. Public visitor contact message (no account) + signed-in learner contact message (linked account)
    pub_msg = client.post(
        "/api/v1/contact",
        json={
            "full_name": "Guest Visitor",
            "email": "guest@example.com",
            "subject": "Question about Amharic voice",
            "message": "How do I enable Amharic read-aloud on mobile?",
            "website": "",
        },
    )
    assert pub_msg.status_code == 201
    pub_id = pub_msg.json()["id"]

    signed_msg = client.post(
        "/api/v1/contact",
        headers=learner_headers,
        json={
            "full_name": "Hanna Tadesse",
            "email": "feedback_learner@gmail.com",
            "subject": "Quiz score sync help",
            "message": "Can I retake networking quizzes multiple times?",
            "website": "",
        },
    )
    assert signed_msg.status_code == 201
    signed_id = signed_msg.json()["id"]

    # Non-admins cannot read/update contact inbox or feedback
    assert client.get("/api/v1/admin/feedback").status_code == 401
    assert client.get("/api/v1/admin/feedback", headers=learner_headers).status_code == 403
    assert client.patch(
        f"/api/v1/admin/contact-messages/{pub_id}",
        headers=learner_headers,
        json={"status": "resolved"},
    ).status_code == 403

    # Admin sees both contact messages + linked user info on the signed-in submission
    inbox = client.get("/api/v1/admin/contact-messages", headers=admin_headers)
    assert inbox.status_code == 200
    inbox_data = inbox.json()
    assert inbox_data["counts"]["total"] == 2
    assert inbox_data["counts"]["new"] == 2
    by_id = {item["id"]: item for item in inbox_data["messages"]}
    assert by_id[pub_id]["account"] is None
    assert by_id[signed_id]["account"]["email"] == "feedback_learner@gmail.com"
    assert by_id[signed_id]["account"]["full_name"] == "Hanna Tadesse"

    # Admin marks messages read / resolved AND attaches an in-app reply cleanly
    contact_reply_res = client.patch(
        f"/api/v1/admin/contact-messages/{signed_id}",
        headers=admin_headers,
        json={
            "status": "resolved",
            "admin_reply": "Yes Hanna! You can retake any quiz anytime from Topics & Quizzes.",
        },
    )
    assert contact_reply_res.status_code == 200
    assert contact_reply_res.json()["status"] == "resolved"
    assert (
        contact_reply_res.json()["admin_reply"]
        == "Yes Hanna! You can retake any quiz anytime from Topics & Quizzes."
    )
    assert contact_reply_res.json()["replied_at"] is not None

    resolved_only = client.get(
        "/api/v1/admin/contact-messages",
        headers=admin_headers,
        params={"status": "resolved"},
    ).json()
    assert len(resolved_only["messages"]) == 1
    assert resolved_only["messages"][0]["id"] == signed_id
    assert resolved_only["counts"]["resolved"] == 1
    assert (
        resolved_only["messages"][0]["admin_reply"]
        == "Yes Hanna! You can retake any quiz anytime from Topics & Quizzes."
    )

    # Signed-in learner retrieves their own contact inquiry & team reply (guest message excluded)
    assert client.get("/api/v1/contact/my-messages").status_code == 401
    my_contact_res = client.get("/api/v1/contact/my-messages", headers=learner_headers)
    assert my_contact_res.status_code == 200
    my_contacts = my_contact_res.json()["messages"]
    assert len(my_contacts) == 1
    assert my_contacts[0]["id"] == signed_id
    assert (
        my_contacts[0]["admin_reply"]
        == "Yes Hanna! You can retake any quiz anytime from Topics & Quizzes."
    )
    assert my_contacts[0]["replied_at"] is not None

    # 2. Learner asks AI Tutor, submits thumbs rating, then adds optional written note
    chat = client.post(
        "/api/v1/assistant/chat",
        headers=learner_headers,
        json={"message": "What is an IP address?", "explanation_language": "en"},
    )
    assert chat.status_code == 200
    msg_id = chat.json()["message_id"]

    r1 = client.post(
        "/api/v1/assistant/feedback",
        headers=learner_headers,
        json={"message_id": msg_id, "rating": "helpful"},
    )
    assert r1.status_code == 201
    r2 = client.post(
        "/api/v1/assistant/feedback",
        headers=learner_headers,
        json={"message_id": msg_id, "rating": "helpful", "comment": "Very clear house analogy!"},
    )
    assert r2.status_code == 201
    # Same feedback row updated with note rather than duplicated
    assert r2.json()["id"] == r1.json()["id"]

    # Admin inspects feedback with learner identity, note, and AI answer context, then accepts it
    fb_res = client.get("/api/v1/admin/feedback", headers=admin_headers)
    assert fb_res.status_code == 200
    fb_data = fb_res.json()
    assert fb_data["counts"]["total"] == 1
    assert fb_data["counts"]["helpful"] == 1
    assert fb_data["counts"]["new"] == 1
    assert fb_data["counts"]["ai_answer"] == 1
    assert fb_data["counts"]["general"] == 0
    item = fb_data["feedback"][0]
    assert item["category"] == "ai_answer"
    assert item["learner"]["id"] == learner_user.id
    assert item["learner"]["full_name"] == "Hanna Tadesse"
    assert item["comment"] == "Very clear house analogy!"
    assert "IP address" in item["answer_preview"]

    reviewed = client.patch(
        f"/api/v1/admin/feedback/{item['id']}",
        headers=admin_headers,
        json={"status": "reviewed"},
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["status"] == "reviewed"
    fb_after = client.get("/api/v1/admin/feedback", headers=admin_headers).json()
    assert fb_after["counts"]["reviewed"] == 1
    assert fb_after["counts"]["new"] == 0

    # 3. Separated General Platform Feedback (categories: language_quality, topic_request, bug_report, suggestion)
    # Unauthenticated general feedback is rejected
    assert (
        client.post(
            "/api/v1/assistant/feedback",
            json={"category": "suggestion", "rating": "helpful", "comment": "Please add Git lessons."},
        ).status_code
        == 401
    )
    # Short/blank comment rejected on general feedback
    assert (
        client.post(
            "/api/v1/assistant/feedback",
            headers=learner_headers,
            json={"category": "language_quality", "rating": "not_helpful", "comment": "hi"},
        ).status_code
        == 422
    )
    gen_fb = client.post(
        "/api/v1/assistant/feedback",
        headers=learner_headers,
        json={
            "category": "language_quality",
            "rating": "not_helpful",
            "comment": "Amharic explanation for DNS could include a clearer analogy.",
        },
    )
    assert gen_fb.status_code == 201
    assert gen_fb.json()["category"] == "language_quality"

    gen_list = client.get(
        "/api/v1/admin/feedback",
        headers=admin_headers,
        params={"category": "general"},
    ).json()
    assert gen_list["counts"]["total"] == 2
    assert gen_list["counts"]["general"] == 1
    assert gen_list["counts"]["ai_answer"] == 1
    assert len(gen_list["feedback"]) == 1
    assert gen_list["feedback"][0]["category"] == "language_quality"
    assert gen_list["feedback"][0]["answer_preview"] is None

    # 4. Two-way Admin Feedback reply + per-user isolated learner feedback history
    gen_id = gen_fb.json()["id"]
    replied = client.patch(
        f"/api/v1/admin/feedback/{gen_id}",
        headers=admin_headers,
        json={
            "status": "reviewed",
            "admin_reply": "Thanks Hanna! We expanded the Amharic DNS analogy with a clearer example.",
        },
    )
    assert replied.status_code == 200
    reply_payload = replied.json()
    assert reply_payload["status"] == "reviewed"
    assert reply_payload["admin_reply"] == "Thanks Hanna! We expanded the Amharic DNS analogy with a clearer example."
    assert reply_payload["replied_at"] is not None

    # Unauthenticated access to personal feedback history is rejected
    assert client.get("/api/v1/assistant/feedback").status_code == 401

    # Submitting learner sees their feedback history + team reply
    my_fb_res = client.get("/api/v1/assistant/feedback", headers=learner_headers)
    assert my_fb_res.status_code == 200
    my_items = my_fb_res.json()["feedback"]
    assert len(my_items) == 2
    by_id = {entry["id"]: entry for entry in my_items}
    assert by_id[gen_id]["status"] == "reviewed"
    assert by_id[gen_id]["admin_reply"] == "Thanks Hanna! We expanded the Amharic DNS analogy with a clearer example."
    assert by_id[gen_id]["replied_at"] is not None

    # Another learner cannot see Hanna's feedback or admin reply
    other_headers, _other_user = _create_google_session_headers(
        "isolated_learner@gmail.com",
        role="learner",
        google_sub="sub-isolated-learner",
        full_name="Isolated Learner",
    )
    other_fb_res = client.get("/api/v1/assistant/feedback", headers=other_headers)
    assert other_fb_res.status_code == 200
    assert other_fb_res.json()["feedback"] == []
    other_contact_res = client.get("/api/v1/contact/my-messages", headers=other_headers)
    assert other_contact_res.status_code == 200
    assert other_contact_res.json()["messages"] == []


def test_seo_security_audit_controls(client: TestClient, monkeypatch):
    """Verify SEO crawler rules, public/private boundary, IDOR fixes, secret hygiene, CORS, and cookies."""
    import xml.etree.ElementTree as ET
    from app.core.config import Settings
    from app.db.models import Conversation, Message
    from app.main import create_app

    # 1. Googlebot can crawl approved public pages and machine SEO files without authentication
    bot_headers = {"User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"}
    robots = client.get("/robots.txt", headers=bot_headers)
    assert robots.status_code == 200
    assert "text/plain" in robots.headers["content-type"]
    robots_body = robots.text
    assert "Allow: /" in robots_body
    assert "Allow: /about" in robots_body
    assert "Allow: /features" in robots_body
    assert "Allow: /contact" in robots_body
    assert "Allow: /assets/" in robots_body
    assert "Disallow: /api/" in robots_body
    assert "Disallow: /admin" in robots_body
    assert "Disallow: /dashboard" in robots_body
    assert "Disallow: /learn" in robots_body
    assert "Disallow: /topics" in robots_body
    assert "Disallow: /login" in robots_body
    assert "Sitemap:" in robots_body
    # Never leak secrets or internal filenames in robots.txt
    for forbidden in (".env", "SECRET_KEY", "GEMINI_API_KEY", "GOOGLE_CLIENT_SECRET", "sqlite", "postgres"):
        assert forbidden not in robots_body

    # Host header poisoning attempt must not inject untrusted origins into robots.txt or sitemap.xml
    poisoned_robots = client.get("/robots.txt", headers={"Host": "evil.attacker.com"})
    assert "evil.attacker.com" not in poisoned_robots.text
    poisoned_sitemap = client.get("/sitemap.xml", headers={"Host": "evil.attacker.com"})
    assert "evil.attacker.com" not in poisoned_sitemap.text

    sitemap = client.get("/sitemap.xml", headers=bot_headers)
    assert sitemap.status_code == 200
    assert "application/xml" in sitemap.headers["content-type"]
    root = ET.fromstring(sitemap.text)
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = [el.text for el in root.findall("sm:url/sm:loc", ns)]
    paths = [urlparse(loc).path for loc in locs if loc]
    assert paths == ["/", "/about", "/features", "/contact"]

    dist_index = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "index.html"
    if dist_index.is_file():
        # Public static assets for favicon & social/search previews must be crawlable (no noindex)
        for asset_path in ("/favicon.svg", "/og-image.png"):
            asset_resp = client.get(asset_path, headers=bot_headers)
            assert asset_resp.status_code == 200
            assert "noindex" not in asset_resp.headers.get("x-robots-tag", "").lower()

        # Public SPA routes stay indexable with unique server-rendered SEO tags, canonical, OG & JSON-LD
        seen_titles = set()
        seen_canonicals = set()
        for pub_path in ("/", "/about", "/features", "/contact"):
            r = client.get(pub_path, headers=bot_headers)
            assert r.status_code == 200
            assert "noindex" not in r.headers.get("x-robots-tag", "").lower()
            assert 'meta name="robots" content="index, follow"' in r.text
            assert 'rel="canonical"' in r.text
            assert 'property="og:title"' in r.text
            assert 'application/ld+json' in r.text
            assert '<h1' in r.text
            title_match = r.text.split("<title>", 1)[1].split("</title>", 1)[0]
            canonical_match = r.text.split('rel="canonical" href="', 1)[1].split('"', 1)[0]
            seen_titles.add(title_match)
            seen_canonicals.add(canonical_match)
        assert len(seen_titles) == 4
        assert len(seen_canonicals) == 4

        # Private, auth, and unknown SPA routes MUST send X-Robots-Tag noindex + meta noindex + no canonical
        for priv_path in ("/learn", "/topics", "/dashboard", "/admin", "/login"):
            r = client.get(priv_path, headers=bot_headers)
            assert r.status_code == 200
            assert "noindex" in r.headers.get("x-robots-tag", "").lower()
            assert "nofollow" in r.headers.get("x-robots-tag", "").lower()
            assert "no-store" in r.headers.get("cache-control", "").lower()
            assert 'meta name="robots" content="noindex, nofollow, noarchive"' in r.text
            assert 'rel="canonical"' not in r.text

        not_found = client.get("/unknown-private-page-xyz", headers=bot_headers)
        assert not_found.status_code == 404
        assert "noindex" in not_found.headers.get("x-robots-tag", "").lower()
        assert 'meta name="robots" content="noindex, nofollow, noarchive"' in not_found.text

        # Static path containment + dotfile protection
        assert client.get("/.env").status_code == 404
        assert client.get("/.git/config").status_code == 404

    # robots.txt is never the sole guard: Googlebot hitting protected APIs MUST still get 401
    for api_path in (
        "/api/v1/dashboard",
        "/api/v1/conversations",
        "/api/v1/topics",
        "/api/v1/quizzes",
        "/api/v1/users/me",
        "/api/v1/admin/users",
        "/api/v1/admin/contact-messages",
        "/api/v1/admin/feedback",
        "/api/v1/admin/analytics/overview",
    ):
        resp = client.get(api_path, headers=bot_headers)
        assert resp.status_code == 401
        assert "noindex" in resp.headers.get("x-robots-tag", "").lower()
        assert resp.headers.get("x-content-type-options") == "nosniff"
        assert resp.headers.get("x-frame-options") == "DENY"

    # 2. Unauthorized admin / mutation endpoints reject non-admin & unauthenticated requests
    learner_a_headers, learner_a = _create_google_session_headers("audit_a@gmail.com", google_sub="sub-audit-a")
    learner_b_headers, learner_b = _create_google_session_headers("audit_b@gmail.com", google_sub="sub-audit-b")
    admin_headers, _admin = _create_google_session_headers("audit_admin@gmail.com", role="admin", google_sub="sub-audit-admin")

    for admin_get in (
        "/api/v1/admin/users",
        "/api/v1/admin/languages",
        "/api/v1/admin/resources",
        "/api/v1/admin/monitoring",
        "/api/v1/admin/contact-messages",
        "/api/v1/admin/feedback",
        "/api/v1/admin/analytics/overview",
        "/api/v1/admin/analytics/users",
        "/api/v1/admin/analytics/activity",
        "/api/v1/admin/analytics/export",
    ):
        assert client.get(admin_get).status_code == 401
        assert client.get(admin_get, headers=learner_a_headers).status_code == 403

    # Reject javascript:/data: XSS URLs in admin educational resources
    bad_resource = client.post(
        "/api/v1/admin/resources",
        headers=admin_headers,
        json={"topic_id": "cybersecurity", "title": "Bad", "source_url": "javascript:alert(1)"},
    )
    assert bad_resource.status_code == 422

    # 3. Cross-user data isolation (IDOR checks for chat history, feedback linking, and legacy null-owner conversations)
    chat_a = client.post(
        "/api/v1/assistant/chat",
        headers=learner_a_headers,
        json={"message": "What is TLS encryption?"},
    )
    assert chat_a.status_code == 200
    conv_a_id = chat_a.json()["conversation_id"]
    msg_a_id = chat_a.json()["message_id"]

    # User B cannot read, append to, delete, or submit feedback on User A's conversation/message
    assert client.get(f"/api/v1/conversations/{conv_a_id}", headers=learner_b_headers).status_code == 403
    assert client.delete(f"/api/v1/conversations/{conv_a_id}", headers=learner_b_headers).status_code == 403
    assert client.post(
        "/api/v1/assistant/chat",
        headers=learner_b_headers,
        json={"message": "Continue this secret chat", "conversation_id": conv_a_id},
    ).status_code == 403
    assert client.post(
        "/api/v1/assistant/voice",
        headers=learner_b_headers,
        data={"transcript": "What is DNS?", "conversation_id": conv_a_id},
    ).status_code == 403
    assert client.post(
        "/api/v1/assistant/feedback",
        headers=learner_b_headers,
        json={"message_id": msg_a_id, "rating": "helpful", "comment": "cross-user probe"},
    ).status_code == 403

    # Legacy unowned conversation (user_id=None) must NEVER be readable/writable by any learner
    db = SessionLocal()
    legacy_conv = Conversation(user_id=None, title="Orphan Legacy Session")
    db.add(legacy_conv)
    db.flush()
    db.add(Message(conversation_id=legacy_conv.id, sender="user", content="Private legacy note", input_type="text"))
    db.commit()
    legacy_conv_id = legacy_conv.id
    db.close()

    assert client.post(
        "/api/v1/assistant/chat",
        headers=learner_b_headers,
        json={"message": "Read orphan conversation", "conversation_id": legacy_conv_id},
    ).status_code == 403
    assert client.post(
        "/api/v1/assistant/chat",
        headers=learner_b_headers,
        json={"message": "Hello", "conversation_id": "nonexistent-conv-id"},
    ).status_code == 404

    # 4. Cookie CSRF enforcement on public /contact when authenticated cookie is sent
    db = SessionLocal()
    now_utc = dt.datetime.now(dt.timezone.utc)
    cookie_sess = AuthSession(
        user_id=learner_a.id,
        csrf_token_hash=hash_token("csrf-audit-secret"),
        created_at=now_utc,
        last_seen_at=now_utc,
        expires_at=now_utc + dt.timedelta(days=1),
    )
    db.add(cookie_sess)
    db.commit()
    cookie_jwt = create_access_token(subject=learner_a.id, role=learner_a.role, jti=cookie_sess.id)
    db.close()

    forged_contact = client.post(
        "/api/v1/contact",
        cookies={"skillvolt_session": cookie_jwt, "skillvolt_csrf": "csrf-audit-secret"},
        json={
            "full_name": "Audit A",
            "email": "audit_a@gmail.com",
            "subject": "CSRF check",
            "message": "Testing CSRF enforcement when browser sends session cookie.",
            "website": "",
        },
    )
    assert forged_contact.status_code == 403

    valid_cookie_contact = client.post(
        "/api/v1/contact",
        cookies={"skillvolt_session": cookie_jwt, "skillvolt_csrf": "csrf-audit-secret"},
        headers={"X-CSRF-Token": "csrf-audit-secret"},
        json={
            "full_name": "Audit A",
            "email": "audit_a@gmail.com",
            "subject": "CSRF check",
            "message": "Valid request carrying matching double-submit CSRF header.",
            "website": "",
        },
    )
    assert valid_cookie_contact.status_code == 201

    # 5. CSV formula injection prevention on admin export
    _formula_user_headers, _fu = _create_google_session_headers(
        email="=CMD|' /C calc'!A0@gmail.com",
        google_sub="sub-formula-user",
    )
    csv_resp = client.get("/api/v1/admin/analytics/export", headers=admin_headers)
    assert csv_resp.status_code == 200
    assert "'=CMD" in csv_resp.text
    assert "\n=CMD" not in csv_resp.text

    # 6. Secret & key hygiene: built bundle, public APIs, and Gemini ASR URLs must not contain secrets
    for pub_url in ("/health", "/api/v1/languages", "/api/v1/contact/info", "/api/v1/auth/google/config"):
        txt = client.get(pub_url).text
        for secret_marker in ("AIza", "SECRET_KEY", "GOOGLE_CLIENT_SECRET", "DATABASE_URL", "password_hash"):
            assert secret_marker not in txt

    bundle_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "assets"
    if bundle_dir.is_dir():
        for js_file in bundle_dir.glob("*.js"):
            js_text = js_file.read_text(encoding="utf-8", errors="ignore")
            for forbidden_str in ("GOOGLE_CLIENT_SECRET", "DATABASE_URL", "SECRET_KEY", "ADMIN_GOOGLE_SUB", "GEMINI_API_KEY"):
                assert forbidden_str not in js_text

    # Verify Gemini ASR sends key in HTTP header (never URL query string ?key=)
    import httpx
    from app.services import speech_service

    gemini_settings = Settings(gemini_api_key="AIza-test-secret-never-in-url", gemini_model="gemini-3.8-flash")
    monkeypatch.setattr(speech_service, "get_settings", lambda: gemini_settings)
    captured_gemini_calls = []

    def fake_gemini_sync_post(self, url, headers=None, json=None):
        captured_gemini_calls.append({"url": url, "headers": headers or {}})
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": "What is DNS?"}]}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx.Client, "post", fake_gemini_sync_post)
    tx_res = speech_service._transcribe_with_gemini(b"WEBM_AUDIO", "audio/webm", "am")
    assert tx_res.text == "What is DNS?"
    assert len(captured_gemini_calls) == 1
    assert "AIza-test-secret-never-in-url" not in captured_gemini_calls[0]["url"]
    assert "?key=" not in captured_gemini_calls[0]["url"]
    assert captured_gemini_calls[0]["headers"].get("x-goog-api-key") == "AIza-test-secret-never-in-url"

    # 7. Open redirect prevention on Google login entry & production CORS/docs hardening
    bad_redirect = client.get("/api/v1/auth/google/login", params={"next": "https://evil.example.com"}, follow_redirects=False)
    # Even if oauth_not_configured or redirect URL is returned, redirect stays internal and never redirects to evil.example.com
    assert "evil.example.com" not in bad_redirect.headers.get("location", "")

    prod_settings = Settings(
        environment="production",
        secret_key="a-very-long-production-secret-key-for-testing-only-123456",
        database_url="sqlite:///./test_skillvolt.db",
        frontend_url="https://skillvolt-1.onrender.com",
        google_site_verification="example-gsc-token-from-env",
        cors_origins="*",
    )
    monkeypatch.setattr("app.main.get_settings", lambda: prod_settings)
    monkeypatch.setattr("app.core.config.get_settings", lambda: prod_settings)
    prod_app = create_app()
    assert prod_app.docs_url is None
    assert prod_app.redoc_url is None
    assert prod_app.openapi_url is None
    with TestClient(prod_app) as prod_client:
        assert prod_client.get("/docs").status_code == 404
        assert prod_client.get("/openapi.json").status_code == 404
        cors_bad = prod_client.options(
            "/api/v1/languages",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert cors_bad.headers.get("access-control-allow-origin") != "*"
        assert cors_bad.headers.get("access-control-allow-origin") != "https://evil.example.com"
        cors_ok = prod_client.options(
            "/api/v1/languages",
            headers={
                "Origin": "https://skillvolt-1.onrender.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert cors_ok.headers.get("access-control-allow-origin") == "https://skillvolt-1.onrender.com"
        assert cors_ok.headers.get("access-control-allow-credentials") == "true"
        prod_sitemap = prod_client.get("/sitemap.xml", headers={"Host": "evil.attacker.com"})
        assert "https://skillvolt-1.onrender.com/about" in prod_sitemap.text
        assert "https://skillvolt-1.onrender.com/features" in prod_sitemap.text
        assert "evil.attacker.com" not in prod_sitemap.text
        if dist_index.is_file():
            home_html = prod_client.get("/").text
            assert '<link rel="canonical" href="https://skillvolt-1.onrender.com/" />' in home_html
            assert '<meta name="google-site-verification" content="example-gsc-token-from-env" />' in home_html


def test_notifications_bell_triggers_isolation_and_telegram_email_alerts(client: TestClient, monkeypatch):
    import httpx
    from app.api.v1 import contact as contact_api
    from app.core.config import Settings
    from app.services import notification_service

    # 1. Unauthenticated callers cannot read or clear notifications
    assert client.get("/api/v1/notifications").status_code == 401
    assert client.post("/api/v1/notifications/read-all").status_code == 401

    learner_a_headers, learner_a = _create_google_session_headers(
        "notif_learner_a@gmail.com",
        role="learner",
        google_sub="sub-notif-a",
        full_name="Mekdes Hailu",
    )
    learner_b_headers, _learner_b = _create_google_session_headers(
        "notif_learner_b@gmail.com",
        role="learner",
        google_sub="sub-notif-b",
        full_name="Dawit Tesfaye",
    )
    admin_headers, _admin = _create_google_session_headers(
        "notif_admin@gmail.com",
        role="admin",
        google_sub="sub-notif-admin",
        full_name="SkillVolt Admin",
    )

    sent_requests = []

    def fake_httpx_post(url, **kwargs):
        sent_requests.append({"url": url, "json": kwargs.get("json"), "headers": kwargs.get("headers")})
        return httpx.Response(200, json={"ok": True, "id": "ext-msg-1"}, request=httpx.Request("POST", url))

    alert_settings = Settings(
        database_url="sqlite:///./test_skillvolt.db",
        secret_key="test-secret-key-notifications",
        admin_email="ops@skillvolt.org",
        frontend_url="https://skillvolt.onrender.com",
        telegram_bot_token="123456:telegram-secret-token",
        telegram_chat_id="-100998877",
        resend_api_key="re_test_secret_key",
        alert_email_to="alerts@skillvolt.org",
    )
    monkeypatch.setattr(httpx, "post", fake_httpx_post)
    monkeypatch.setattr(contact_api, "get_settings", lambda: alert_settings)
    monkeypatch.setattr(notification_service, "get_settings", lambda: alert_settings)

    # 2. Signed-in learner sends Contact inquiry -> triggers admin bell alert + Telegram + Resend email (HTML-escaped)
    c_res = client.post(
        "/api/v1/contact",
        headers=learner_a_headers,
        json={
            "full_name": "Mekdes Hailu",
            "email": "notif_learner_a@gmail.com",
            "subject": "Audio playback issue <script>alert(1)</script>",
            "message": "Voice playback stops mid-sentence on Android.",
            "website": "",
        },
    )
    assert c_res.status_code == 201
    contact_id = c_res.json()["id"]

    # Verify Telegram Bot API & Resend API received safe payloads
    tg_calls = [r for r in sent_requests if "api.telegram.org" in r["url"]]
    resend_calls = [r for r in sent_requests if "api.resend.com/emails" in r["url"]]
    assert len(tg_calls) == 1
    assert tg_calls[0]["url"].endswith("/bot123456:telegram-secret-token/sendMessage")
    assert tg_calls[0]["json"]["chat_id"] == "-100998877"
    assert "Audio playback issue" in tg_calls[0]["json"]["text"]

    assert len(resend_calls) == 1
    assert resend_calls[0]["headers"]["Authorization"] == "Bearer re_test_secret_key"
    assert resend_calls[0]["json"]["to"] == ["alerts@skillvolt.org"]
    assert "<script>" not in resend_calls[0]["json"]["html"]
    assert "&lt;script&gt;" in resend_calls[0]["json"]["html"]

    # 3. Signed-in learner submits general feedback -> triggers admin feedback notification + external alerts
    f_res = client.post(
        "/api/v1/assistant/feedback",
        headers=learner_a_headers,
        json={
            "category": "bug_report",
            "rating": "not_helpful",
            "comment": "Sidebar overlap on narrow phones.",
        },
    )
    assert f_res.status_code == 201
    feedback_id = f_res.json()["id"]

    # Admin sees both unread admin notifications
    admin_feed = client.get("/api/v1/notifications", headers=admin_headers)
    assert admin_feed.status_code == 200
    admin_payload = admin_feed.json()
    assert admin_payload["unread_count"] == 2
    kinds = {n["kind"] for n in admin_payload["notifications"]}
    assert kinds == {"contact_submitted", "feedback_submitted"}

    first_admin_notif_id = admin_payload["notifications"][0]["id"]
    # Learner cannot read-mark an admin notification (403 Forbidden)
    assert (
        client.patch(
            f"/api/v1/notifications/{first_admin_notif_id}/read",
            headers=learner_a_headers,
        ).status_code
        == 403
    )

    # Admin marks one read, then marks all read
    mark_one = client.patch(
        f"/api/v1/notifications/{first_admin_notif_id}/read",
        headers=admin_headers,
    )
    assert mark_one.status_code == 200
    assert mark_one.json()["is_read"] is True
    assert client.get("/api/v1/notifications", headers=admin_headers).json()["unread_count"] == 1
    assert client.post("/api/v1/notifications/read-all", headers=admin_headers).status_code == 200
    assert client.get("/api/v1/notifications", headers=admin_headers).json()["unread_count"] == 0

    # 4. Admin replies to Learner A's contact & feedback -> Learner A gets isolated notifications, Learner B gets NONE
    assert (
        client.patch(
            f"/api/v1/admin/contact-messages/{contact_id}",
            headers=admin_headers,
            json={"status": "resolved", "admin_reply": "Fixed Android audio chunking!"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/admin/feedback/{feedback_id}",
            headers=admin_headers,
            json={"status": "reviewed", "admin_reply": "Thank you, drawer layout updated!"},
        ).status_code
        == 200
    )

    learner_a_feed = client.get("/api/v1/notifications", headers=learner_a_headers).json()
    assert learner_a_feed["unread_count"] == 2
    assert {n["kind"] for n in learner_a_feed["notifications"]} == {
        "contact_replied",
        "feedback_replied",
    }

    learner_b_feed = client.get("/api/v1/notifications", headers=learner_b_headers).json()
    assert learner_b_feed["unread_count"] == 0
    assert learner_b_feed["notifications"] == []

    # Learner B cannot mark Learner A's notification read
    a_notif_id = learner_a_feed["notifications"][0]["id"]
    assert (
        client.patch(
            f"/api/v1/notifications/{a_notif_id}/read",
            headers=learner_b_headers,
        ).status_code
        == 403
    )

    # Non-sensitive monitoring exposes booleans without secrets
    from app.api.v1 import admin as admin_api

    monkeypatch.setattr(admin_api, "get_settings", lambda: alert_settings)
    mon = client.get("/api/v1/admin/monitoring", headers=admin_headers)
    assert mon.status_code == 200
    mon_json = mon.json()
    assert mon_json["service"]["telegram_alerts_configured"] is True
    assert mon_json["service"]["email_alerts_configured"] is True
    assert "telegram-secret-token" not in mon.text
    assert "re_test_secret_key" not in mon.text

    # 5. Admin diagnostic test-alerts endpoint: RBAC, bot-prefix/quote cleanup, and actionable error reporting
    assert (
        client.post("/api/v1/admin/notifications/test-alerts", headers=learner_a_headers).status_code
        == 403
    )

    prefixed_settings = Settings(
        database_url="sqlite:///./test_skillvolt.db",
        secret_key="test-secret-key-notifications",
        admin_email="ops@skillvolt.org",
        telegram_bot_token=' "bot123456:telegram-secret-token" ',
        telegram_chat_id='"-100998877"',
    )
    monkeypatch.setattr(admin_api, "get_settings", lambda: prefixed_settings)

    def fake_tg_forbidden(url, **kwargs):
        assert url == "https://api.telegram.org/bot123456:telegram-secret-token/sendMessage"
        assert kwargs["json"]["chat_id"] == "-100998877"
        return httpx.Response(
            403,
            json={"ok": False, "description": "Forbidden: bot can't initiate conversation with a user"},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx, "post", fake_tg_forbidden)
    diag = client.post("/api/v1/admin/notifications/test-alerts", headers=admin_headers)
    assert diag.status_code == 200
    diag_json = diag.json()
    assert diag_json["telegram"]["configured"] is True
    assert diag_json["telegram"]["ok"] is False
    assert diag_json["telegram"]["status_code"] == 403
    assert "bot can't initiate conversation" in diag_json["telegram"]["detail"]
    assert "telegram-secret-token" not in diag.text


def test_streaming_chat_and_tts_caching_latency_optimizations(client: TestClient, monkeypatch):
    import httpx
    from app.services import ai_engine, speech_service

    # 1. Stream endpoint enforces authentication
    unauth = client.post(
        "/api/v1/assistant/chat/stream",
        json={"message": "What is DNS?", "explanation_language": "en"},
    )
    assert unauth.status_code == 401

    # 2. Incremental JSON & prose answer extraction for live SSE typing
    assert ai_engine._extract_live_answer_prefix('{"steps": ["x"]') is None
    assert (
        ai_engine._extract_live_answer_prefix('{"answer": "Hello\\n\\"AI\\" world')
        == 'Hello\n"AI" world'
    )
    assert (
        ai_engine._extract_live_answer_prefix('{"answer": "Done.", "steps": ["one"]}')
        == "Done."
    )
    assert (
        ai_engine._extract_live_answer_prefix("Plain prose answer longer than forty characters streamed smoothly.")
        == "Plain prose answer longer than forty characters streamed smoothly."
    )

    learner_a_headers, _ua = _create_google_session_headers("stream_a@gmail.com")
    learner_b_headers, _ub = _create_google_session_headers("stream_b@gmail.com")

    ai_engine._UNAVAILABLE_MODEL_UNTIL.clear()
    speech_service._TTS_AUDIO_CACHE.clear()
    attempted_models = []

    class _MockStreamResponse:
        def __init__(self, status_code: int, lines=None, req=None):
            self.status_code = status_code
            self._lines = lines or []
            self.request = req

        def raise_for_status(self):
            if self.status_code >= 400:
                raise httpx.HTTPStatusError(
                    f"HTTP {self.status_code}",
                    request=self.request,
                    response=httpx.Response(self.status_code, request=self.request),
                )

        async def aiter_lines(self):
            for line in self._lines:
                yield line

    class _MockStreamCtx:
        def __init__(self, resp):
            self._resp = resp

        async def __aenter__(self):
            return self._resp

        async def __aexit__(self, exc_type, exc, tb):
            return False

    def fake_stream(self_client, method, url, **kwargs):
        payload = kwargs.get("json") or {}
        model = payload.get("model")
        attempted_models.append(model)
        assert method == "POST"
        assert url == "https://mock.llm/v1/chat/completions"
        assert payload.get("stream") is True
        req = httpx.Request(method, url)
        if model == "broken-404-model":
            return _MockStreamCtx(_MockStreamResponse(404, req=req))
        sse_lines = [
            'data: {"choices":[{"delta":{"content":"{\\"answer\\": \\"DNS maps "}}]}',
            'data: {"choices":[{"delta":{"content":"names to "}}]}',
            (
                'data: {"choices":[{"delta":{"content":"IP addresses.\\", '
                '\\"examples\\": [\\"8.8.8.8\\"], '
                '\\"steps\\": [\\"Query resolver\\"], '
                '\\"analogy\\": \\"Like a phonebook.\\", '
                '\\"suggested_follow_up\\": [\\"How does DNS cache work?\\"]}"}}]}'
            ),
            "data: [DONE]",
        ]
        return _MockStreamCtx(_MockStreamResponse(200, lines=sse_lines, req=req))

    monkeypatch.setattr(httpx.AsyncClient, "stream", fake_stream)
    teaching_engine.primary = ai_engine.OpenAICompatibleProvider(
        api_key="test-key",
        base_url="https://mock.llm/v1",
        model="broken-404-model",
        fallback_models=["fast-ok-model"],
    )

    try:
        # 3. Live SSE stream with 404 model cooldown fallback and DB persistence
        res = client.post(
            "/api/v1/assistant/chat/stream",
            headers=learner_a_headers,
            json={
                "message": "What is DNS?",
                "explanation_language": "en",
                "learning_level": "beginner",
                "technical_term_mode": "mixed",
            },
        )
        assert res.status_code == 200
        assert res.headers["content-type"].startswith("text/event-stream")
        assert res.headers.get("x-accel-buffering") == "no"

        events = [
            json.loads(line[5:].strip())
            for line in res.text.splitlines()
            if line.startswith("data:") and line[5:].strip()
        ]
        deltas = [ev["text"] for ev in events if ev.get("type") == "delta"]
        done_events = [ev for ev in events if ev.get("type") == "done"]
        assert len(deltas) >= 2
        assert "".join(deltas) == "DNS maps names to IP addresses."
        assert len(done_events) == 1
        final_resp = done_events[0]["response"]
        assert final_resp["answer"] == "DNS maps names to IP addresses."
        assert final_resp["provider_mode"] == "external_llm"
        conv_id = final_resp["conversation_id"]
        assert conv_id and final_resp["message_id"]
        assert attempted_models == ["broken-404-model", "fast-ok-model"]
        assert ("https://mock.llm/v1", "broken-404-model") in ai_engine._UNAVAILABLE_MODEL_UNTIL

        # 4. IDOR protection blocks streaming into another user's conversation before opening stream
        forbidden = client.post(
            "/api/v1/assistant/chat/stream",
            headers=learner_b_headers,
            json={
                "message": "Hijack attempt",
                "explanation_language": "en",
                "conversation_id": conv_id,
                "history": [{"sender": "user", "content": "prior"}],
            },
        )
        assert forbidden.status_code == 403

        # 5. Subsequent stream skips cooled-down 404 model directly
        attempted_models.clear()
        res_cached_skip = client.post(
            "/api/v1/assistant/chat/stream",
            headers=learner_a_headers,
            json={
                "message": "Follow up on DNS?",
                "explanation_language": "en",
                "conversation_id": conv_id,
            },
        )
        assert res_cached_skip.status_code == 200
        assert attempted_models == ["fast-ok-model"]

        # Verify persisted turns in conversation history
        conv_res = client.get(f"/api/v1/conversations/{conv_id}", headers=learner_a_headers)
        assert conv_res.status_code == 200
        msgs = conv_res.json()["messages"]
        assert len(msgs) == 4
        assert msgs[1]["content"] == "DNS maps names to IP addresses."

        # 6. Server-side TTS LRU caching avoids repeated upstream synthesis for identical text
        tts_calls = {"count": 0}

        async def fake_addis_tts_cached(clean_text: str, lang_norm: str):
            tts_calls["count"] += 1
            return (b"ID3CACHEAUDIO" + clean_text.encode("utf-8")[:32]), "audio/mpeg", None

        monkeypatch.setattr(speech_service, "_synthesize_with_addis_tts", fake_addis_tts_cached)
        tts_payload = {"text": "DNS translates names into numbers.", "language": "am"}
        tts_first = client.post("/api/v1/assistant/tts", headers=learner_a_headers, json=tts_payload)
        tts_second = client.post("/api/v1/assistant/tts", headers=learner_a_headers, json=tts_payload)
        assert tts_first.status_code == 200
        assert tts_second.status_code == 200
        assert tts_first.content == tts_second.content
        assert tts_calls["count"] == 1
        assert tts_first.headers.get("x-tts-provider") == "addis"
        assert tts_second.headers.get("x-tts-provider") == "cache"
        assert "tts;dur=" in (tts_second.headers.get("server-timing") or "")

        tts_third = client.post(
            "/api/v1/assistant/tts",
            headers=learner_a_headers,
            json={"text": "A brand new sentence misses cache.", "language": "am"},
        )
        assert tts_third.status_code == 200
        assert tts_calls["count"] == 2

        # 7. Background prewarm with log_usage=False skips analytics DB write, while log_usage=True records once
        from app.db.models import AnalyticsEvent

        with SessionLocal() as check_db:
            before_tts_events = (
                check_db.query(AnalyticsEvent)
                .filter(AnalyticsEvent.event_type == "TextToSpeechUsed")
                .count()
            )
        tts_prewarm = client.post(
            "/api/v1/assistant/tts",
            headers=learner_a_headers,
            json={"text": "Prewarm only chunk zero.", "language": "am", "log_usage": False},
        )
        assert tts_prewarm.status_code == 200
        with SessionLocal() as check_db:
            after_prewarm_events = (
                check_db.query(AnalyticsEvent)
                .filter(AnalyticsEvent.event_type == "TextToSpeechUsed")
                .count()
            )
        assert after_prewarm_events == before_tts_events

        # 8. Gemini uses reasoning_effort='low', caches 400 unsupported models, and skips redundant retry
        ai_engine._UNSUPPORTED_REASONING_MODELS.clear()
        seen_reasoning = []

        def fake_google_stream(self_client, method, url, **kwargs):
            payload = kwargs.get("json") or {}
            seen_reasoning.append(payload.get("reasoning_effort"))
            req = httpx.Request(method, url)
            if "reasoning_effort" in payload:
                return _MockStreamCtx(_MockStreamResponse(400, req=req))
            sse_lines = [
                'data: {"choices":[{"delta":{"content":"{\\"answer\\": \\"Fast reply.\\"}"}}]}',
                "data: [DONE]",
            ]
            return _MockStreamCtx(_MockStreamResponse(200, lines=sse_lines, req=req))

        monkeypatch.setattr(httpx.AsyncClient, "stream", fake_google_stream)
        teaching_engine.primary = ai_engine.OpenAICompatibleProvider(
            api_key="test-key",
            base_url="https://generativelanguage.googleapis.com/v1beta/openai",
            model="gemini-3.8-flash",
        )
        g_res = client.post(
            "/api/v1/assistant/chat/stream",
            headers=learner_a_headers,
            json={"message": "What is HTTP?", "explanation_language": "en"},
        )
        assert g_res.status_code == 200
        g_res_2 = client.post(
            "/api/v1/assistant/chat/stream",
            headers=learner_a_headers,
            json={"message": "What is HTTPS?", "explanation_language": "en"},
        )
        assert g_res_2.status_code == 200
        assert seen_reasoning == ["low", None, None]
        g_events = [
            json.loads(line[5:].strip())
            for line in g_res.text.splitlines()
            if line.startswith("data:") and line[5:].strip()
        ]
        assert any(ev.get("type") == "done" and ev["response"]["answer"] == "Fast reply." for ev in g_events)
    finally:
        ai_engine._UNAVAILABLE_MODEL_UNTIL.clear()
        ai_engine._UNSUPPORTED_REASONING_MODELS.clear()
        speech_service._TTS_AUDIO_CACHE.clear()
        speech_service._ADDIS_TTS_COOLDOWN_UNTIL = 0.0


def test_addis_tts_timeout_fails_over_without_multi_voice_loop(monkeypatch):
    import asyncio
    import httpx
    from app.core.config import Settings
    from app.services import speech_service

    speech_service._ADDIS_TTS_COOLDOWN_UNTIL = 0.0
    monkeypatch.setattr(
        speech_service, "get_settings", lambda: Settings(addis_api_key="sk_addis_timeout")
    )
    attempts = []

    async def fake_timeout_post(self, url, headers=None, json=None):
        attempts.append((url, (json or {}).get("voice_id")))
        raise httpx.ConnectTimeout("connect timed out", request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_timeout_post)
    try:
        audio, mime, err = asyncio.run(
            speech_service._synthesize_with_addis_tts("ሰላም።", "am")
        )
        assert audio is None and mime is None
        assert "ConnectTimeout" in (err or "")
        # Timeout breaks immediately on first voice candidate rather than stalling 3x
        assert len(attempts) == 1

        # Subsequent call within cooldown short-circuits without any HTTP post
        audio2, mime2, err2 = asyncio.run(
            speech_service._synthesize_with_addis_tts("ሰላም።", "am")
        )
        assert audio2 is None and mime2 is None
        assert "bypassed" in (err2 or "")
        assert len(attempts) == 1
    finally:
        speech_service._ADDIS_TTS_COOLDOWN_UNTIL = 0.0


def test_native_gemini_chat_provider_streaming_and_thinking_cache(client: TestClient, monkeypatch):
    import httpx
    from app.core.config import Settings
    from app.services import ai_engine

    headers_a, _u = _create_google_session_headers("native_gem@gmail.com")
    ai_engine._UNAVAILABLE_MODEL_UNTIL.clear()
    ai_engine._GEMINI_THINKING_MODES.clear()

    gemini_settings = Settings(
        llm_provider="gemini",
        gemini_api_key="AIza-native-chat-secret",
        gemini_model="gemini-3.8-flash",
        llm_timeout_seconds=12.0,
    )
    monkeypatch.setattr(ai_engine, "get_settings", lambda: gemini_settings)
    assert isinstance(teaching_engine._resolve_primary("en"), ai_engine.GeminiNativeChatProvider)

    captured_calls = []

    class _StreamResp:
        def __init__(self, status_code, lines=None, req=None):
            self.status_code = status_code
            self._lines = lines or []
            self.request = req

        def raise_for_status(self):
            if self.status_code >= 400:
                raise httpx.HTTPStatusError(
                    f"HTTP {self.status_code}",
                    request=self.request,
                    response=httpx.Response(self.status_code, request=self.request),
                )

        async def aiter_lines(self):
            for line in self._lines:
                yield line

    class _Ctx:
        def __init__(self, resp):
            self._resp = resp

        async def __aenter__(self):
            return self._resp

        async def __aexit__(self, exc_type, exc, tb):
            return False

    def fake_native_stream(self_client, method, url, **kwargs):
        hdrs = kwargs.get("headers") or {}
        payload = kwargs.get("json") or {}
        gen_cfg = payload.get("generationConfig") or {}
        t_lvl = (gen_cfg.get("thinkingConfig") or {}).get("thinkingLevel")
        captured_calls.append({"url": url, "headers": hdrs, "thinkingLevel": t_lvl})
        assert hdrs.get("x-goog-api-key") == "AIza-native-chat-secret"
        assert "?key=" not in url
        assert ":streamGenerateContent?alt=sse" in url
        req = httpx.Request(method, url)
        if t_lvl == "MINIMAL":
            return _Ctx(_StreamResp(400, req=req))
        sse_lines = [
            'data: {"candidates":[{"content":{"parts":[{"thought":true,"text":"hidden"},{"text":"{\\"answer\\": \\"TLS keeps "}]}}]}',
            'data: {"candidates":[{"content":{"parts":[{"text":"traffic private.\\", \\"examples\\": [\\"HTTPS\\"], \\"steps\\": [\\"Handshake\\"], \\"analogy\\": \\"Sealed envelope.\\", \\"suggested_follow_up\\": [\\"What is a certificate?\\"]}"}]}}]}',
        ]
        return _Ctx(_StreamResp(200, lines=sse_lines, req=req))

    monkeypatch.setattr(httpx.AsyncClient, "stream", fake_native_stream)

    try:
        r1 = client.post(
            "/api/v1/assistant/chat/stream",
            headers=headers_a,
            json={"message": "What is TLS?", "explanation_language": "en"},
        )
        assert r1.status_code == 200
        ev1 = [
            json.loads(line[5:].strip())
            for line in r1.text.splitlines()
            if line.startswith("data:") and line[5:].strip()
        ]
        deltas = "".join(e["text"] for e in ev1 if e.get("type") == "delta")
        assert deltas == "TLS keeps traffic private."
        done = [e for e in ev1 if e.get("type") == "done"]
        assert len(done) == 1
        assert done[0]["response"]["answer"] == "TLS keeps traffic private."
        assert [c["thinkingLevel"] for c in captured_calls] == ["MINIMAL", "LOW"]

        # Second call reuses cached LOW thinkingLevel directly with zero 400 retry
        r2 = client.post(
            "/api/v1/assistant/chat/stream",
            headers=headers_a,
            json={"message": "What is SSL?", "explanation_language": "en"},
        )
        assert r2.status_code == 200
        assert [c["thinkingLevel"] for c in captured_calls] == ["MINIMAL", "LOW", "LOW"]

        # Timed-out primary model fails over to gemini-3.5-flash-lite and cools down primary
        captured_models = []

        def fake_timeout_then_lite(self_client, method, url, **kwargs):
            model_id = url.split("/models/")[1].split(":")[0]
            captured_models.append(model_id)
            req = httpx.Request(method, url)
            if model_id == "gemini-3.8-flash":
                raise TimeoutError("slow primary model")
            return _Ctx(
                _StreamResp(
                    200,
                    lines=[
                        'data: {"candidates":[{"content":{"parts":[{"text":"{\\"answer\\": \\"Lite model fast answer.\\"}"}]}}]}'
                    ],
                    req=req,
                )
            )

        monkeypatch.setattr(httpx.AsyncClient, "stream", fake_timeout_then_lite)
        r3 = client.post(
            "/api/v1/assistant/chat/stream",
            headers=headers_a,
            json={"message": "What is SSH?", "explanation_language": "en"},
        )
        assert r3.status_code == 200
        assert captured_models == ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
        ev3 = [
            json.loads(line[5:].strip())
            for line in r3.text.splitlines()
            if line.startswith("data:") and line[5:].strip()
        ]
        assert any(
            e.get("type") == "done" and e["response"]["answer"] == "Lite model fast answer."
            for e in ev3
        )

        # Follow-up skips cooled-down gemini-3.8-flash completely
        captured_models.clear()
        r4 = client.post(
            "/api/v1/assistant/chat/stream",
            headers=headers_a,
            json={"message": "What is SFTP?", "explanation_language": "en"},
        )
        assert r4.status_code == 200
        assert captured_models == ["gemini-3.5-flash-lite"]
    finally:
        ai_engine._UNAVAILABLE_MODEL_UNTIL.clear()
        ai_engine._GEMINI_THINKING_MODES.clear()
        ai_engine._ADDIS_CHAT_COOLDOWN_UNTIL = 0.0
