
# SkillVolt: Multilingual AI-Powered Technology Learning Assistant

> **Technology should speak your language.**

SkillVolt is a web-based AI learning assistant built with **React + Vite + Tailwind CSS** and **Python FastAPI + SQLAlchemy** (PostgreSQL-ready, SQLite default for local MVP). It supports **Amharic (`am`)** and **English (`en`)** with an extensible language registry for additional Ethiopian languages (`om`, `ti`, `so`, `sid`).

## Features
- **Landing Page & Guided Onboarding**: Platform overview, text/voice/screenshot explanation, supported languages, and one-click sample technology questions.
- **Adaptive AI Teaching Engine**: Explains concepts at **Beginner**, **Intermediate**, or **Advanced** levels with real-world analogies, practical examples, step-by-step guidance, safety warnings, and **Explain Simpler** / **More Detail** actions.
- **Multilingual & Technical Term Preservation**: Supports `mixed`, `english`, and `translated` technical terminology modes.
- **Voice Input & Audio Playback**: English uses browser Web Speech; **Amharic uses self-hosted Ethio-ASR** (MediaRecorder upload → `/assistant/voice`) when ASR deps are installed, with text fallback always available.
- **Screenshot & Image Understanding**: Validated image upload (`PNG`, `JPEG`, `WebP`, max 5 MB) with vision-capable LLM support and local guidance fallback.
- **Learning Dashboard**: Progress, recent conversations, quiz results, and topic recommendations for signed-in learners.
- **Admin Panel**: User management, language toggles, educational resources, and service monitoring.
- **Optional Accounts, History, Topics & Quizzes**: JWT authentication, saved preferences, conversation history, curated learning topics, and interactive quizzes.
- **Production-ready packaging**: PostgreSQL via Docker Compose, nginx frontend proxy, and deployment checklist in `DEPLOY.md`.

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env` and set a Gemini key for live AI answers:

```bash
GEMINI_API_KEY=your-google-ai-studio-key
GEMINI_MODEL=gemini-2.0-flash
```

Get a key at [Google AI Studio](https://aistudio.google.com/apikey).  
You can also use `LLM_API_KEY` (OpenRouter) or `OPENAI_API_KEY` instead.  
If no key is set, SkillVolt runs in **Local Educational Fallback Mode**.

### 2. Backend (FastAPI)
```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend (React + Vite + Tailwind)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 4. Run Tests & Production Build
```bash
.venv/bin/pytest backend/tests -v
cd frontend && npm run build
```

### 5. Amharic Ethio-ASR (optional but recommended)
Use the **CPU** PyTorch index (avoids a ~GB CUDA download):
```bash
.venv/bin/pip install -r backend/requirements-asr.txt \
  --index-url https://download.pytorch.org/whl/cpu \
  --extra-index-url https://pypi.org/simple
# first Amharic mic request downloads badrex/Ethio-ASR-amharic (~600M)
# lighter CPU option:
#   ASR_MODEL_ID=b1n1yam/shook-tiny-amharic-600hr
```
Requires system `ffmpeg`. Without these packages, Amharic falls back to browser STT / text.

### 6. Production / Docker
See [`DEPLOY.md`](DEPLOY.md) for PostgreSQL, secrets, HTTPS, and admin bootstrap.

```bash
docker compose up --build
```

