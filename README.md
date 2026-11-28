# SkillVolt: Multilingual AI-Powered Technology Learning Assistant

> **Technology should speak your language.**

SkillVolt is a web-based AI learning assistant built with **React + Vite + Tailwind CSS** and **Python FastAPI + SQLAlchemy** (PostgreSQL-ready, SQLite default for local MVP). It supports **Amharic (`am`)** and **English (`en`)** with an extensible language registry for additional Ethiopian languages (`om`, `ti`, `so`, `sid`).

## Features
- **Landing Page & Guided Onboarding**: Platform overview, text/voice/screenshot explanation, supported languages, and one-click sample technology questions.
- **Adaptive AI Teaching Engine**: Explains concepts at **Beginner**, **Intermediate**, or **Advanced** levels with real-world analogies, practical examples, step-by-step guidance, safety warnings, and **Explain Simpler** / **More Detail** actions.
- **Multilingual & Technical Term Preservation**: Supports `mixed`, `english`, and `translated` technical terminology modes.
- **Voice Input & Audio Playback**: Browser Web Speech API (`en-US` / `am-ET`) microphone input with live transcript display, plus SpeechSynthesis audio playback & replay, and explicit text fallback.
- **Screenshot & Image Understanding**: Validated image upload (`PNG`, `JPEG`, `WebP`, max 5 MB) with vision-capable LLM support and local guidance fallback.
- **Optional Accounts, History, Topics & Quizzes**: JWT authentication, saved preferences, conversation history, curated learning topics, and interactive quizzes.

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env` and optionally set `LLM_API_KEY` (or `OPENROUTER_API_KEY` / `OPENAI_API_KEY`).
If no key is set, SkillVolt runs in **Local Educational Fallback Mode** so core demos and tests work offline.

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

