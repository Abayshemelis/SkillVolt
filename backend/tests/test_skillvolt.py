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
    assert codes["om"]["is_active"] is False  # Planned Ethiopian language foundation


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

