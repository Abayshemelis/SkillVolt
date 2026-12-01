"""Backend test suite covering SRS Section 15.2 test cases and API contracts."""

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure backend/ is importable and use an isolated test database
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))
os.environ["DATABASE_URL"] = "sqlite:///./test_skillvolt.db"
os.environ["LLM_API_KEY"] = ""
os.environ["OPENROUTER_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""

from app.core.security import rate_limiter  # noqa: E402
from app.db.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.ai_engine import AIProvider, TeachingRequest, teaching_engine  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db_and_limits():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    rate_limiter.reset()
    teaching_engine.primary = None
    yield
    rate_limiter.reset()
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
    res = client.post(
        "/api/v1/assistant/chat",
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
    res = client.post(
        "/api/v1/assistant/chat",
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
    res = client.post(
        "/api/v1/assistant/chat",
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
    empty_res = client.post(
        "/api/v1/assistant/chat",
        json={"message": "   ", "explanation_language": "en"},
    )
    assert empty_res.status_code == 422

    invalid_res = client.post(
        "/api/v1/assistant/chat",
        json={"message": "What is DNS?", "learning_level": "invalid-level"},
    )
    assert invalid_res.status_code == 422


def test_tc10_and_tc11_image_upload_valid_and_invalid(client: TestClient):
    # Valid minimal PNG signature
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    ok_res = client.post(
        "/api/v1/assistant/image",
        files={"image": ("screenshot.png", png_bytes, "image/png")},
        data={"question": "What does this error mean?", "explanation_language": "en"},
    )
    assert ok_res.status_code == 200
    assert "validated" in ok_res.json()["answer"].lower()

    # Invalid file disguised as PNG
    bad_res = client.post(
        "/api/v1/assistant/image",
        files={"image": ("malware.exe", b"MZ\x90\x00", "image/png")},
        data={"question": "Explain"},
    )
    assert bad_res.status_code == 400


def test_tc12_disconnected_ai_provider_handled_gracefully(client: TestClient):
    class FailingProvider(AIProvider):
        async def generate(self, req: TeachingRequest):
            raise ConnectionError("Simulated AI provider outage")

    teaching_engine.primary = FailingProvider()
    res = client.post(
        "/api/v1/assistant/chat",
        json={"message": "What is a firewall?", "explanation_language": "en"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["provider_error"] is not None
    assert "ConnectionError" in data["provider_error"]
    assert "firewall" in data["answer"].lower()


def test_fr15_off_topic_scope_enforcement(client: TestClient):
    res = client.post(
        "/api/v1/assistant/chat",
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
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": "learner@skillvolt.et", "password": "securepassword123"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "learner@skillvolt.et"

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

    topics = client.get("/api/v1/topics")
    assert topics.status_code == 200
    assert len(topics.json()["topics"]) >= 5

    quizzes = client.get("/api/v1/quizzes")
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
    caps = client.get("/api/v1/assistant/speech-capabilities", params={"language": "am"})
    assert caps.status_code == 200
    body = caps.json()
    assert body["language"] == "am"
    assert body["fallback"] == "text"
    assert "server_asr_configured" in body

    # Without ASR deps, browser transcript path still works (FR-29)
    voice = client.post(
        "/api/v1/assistant/voice",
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

    wav_header = (
        b"RIFF$\x00\x00\x00WAVEfmt "
        b"\x10\x00\x00\x00\x01\x00\x01\x00"
        b"\x80>\x00\x00\x00}\x00\x00\x02\x00\x10\x00"
        b"data\x00\x00\x00\x00"
    )
    res = client.post(
        "/api/v1/assistant/voice",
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
    from app.core.security import hash_password
    from app.db.database import SessionLocal
    from app.db.models import User, UserPreference

    db = SessionLocal()
    admin = User(
        email="admin@skillvolt.et",
        password_hash=hash_password("adminpassword123"),
        role="admin",
        is_active=True,
    )
    db.add(admin)
    db.flush()
    db.add(UserPreference(user_id=admin.id))
    db.commit()
    db.close()

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@skillvolt.et", "password": "adminpassword123"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    monitoring = client.get("/api/v1/admin/monitoring", headers=headers)
    assert monitoring.status_code == 200
    assert "counts" in monitoring.json()

    users = client.get("/api/v1/admin/users", headers=headers)
    assert users.status_code == 200
    assert any(u["email"] == "admin@skillvolt.et" for u in users.json()["users"])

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

    forbidden = client.post(
        "/api/v1/auth/register",
        json={"email": "learner2@skillvolt.et", "password": "securepassword123"},
    )
    learner_headers = {"Authorization": f"Bearer {forbidden.json()['access_token']}"}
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

    raw_lesson = "# 🔐 **Important:** ⭐\n- First point\n- `5 * 4 = 20`\n---"
    res = client.post(
        "/api/v1/assistant/tts",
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





