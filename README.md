# SkillVolt: Multilingual AI-Powered Technology Learning Assistant

> **Technology should speak your language.**

SkillVolt is a web-based AI technology learning platform built with **React + Vite + Tailwind CSS** and **Python FastAPI + SQLAlchemy** (SQLite for local development, Neon PostgreSQL in production). It supports **6 languages** — **English (`en`)**, **Amharic (`am`)**, **Afaan Oromo (`om`)**, **Tigrinya (`ti`)**, **Somali (`so`)**, and **Sidama (`sid`)** — with mandatory **Google OAuth 2.0 / OpenID Connect** authentication protecting all learning workspaces, chat history, voice/vision tools, analytics, and admin workflows.

---

## Core Features

- **Mandatory Google OAuth 2.0 / OIDC Authentication**:
  - Individual user accounts keyed on Google's immutable `sub` claim (never merged by email alone) with authorization code + PKCE, `state`/`nonce` checks, CSRF protection (`skillvolt_csrf`), and `HttpOnly`, `SameSite` session cookies (`skillvolt_session`).
  - Public **Home**, **About Us**, **Contact Us**, and **Login** pages remain open, while the AI Tutor, Topics & Quizzes, Learning Dashboard, Speech, Vision, and Admin routes require verified sign-in.
- **Multilingual AI Teaching Engine**:
  - Strict technology-only scope across **Beginner**, **Intermediate**, and **Advanced** depth levels with real-world analogies, practical examples, step-by-step instructions, safety warnings, and **Explain Simpler** / **More Detail** actions.
  - Supports `mixed`, `english`, and `translated` technical term modes across **6 supported languages** (`en`, `am`, `om`, `ti`, `so`, `sid`).
  - **Smart Multi-Provider Routing (`LLM_PROVIDER=auto`)**: Prioritizes **Addis AI** (`ADDIS_API_KEY`) for Ethiopian local languages and **Google Gemini** (`GEMINI_API_KEY`, default `gemini-3.8-flash`) with OpenRouter/OpenAI compatibility, transient retries, automatic model fallback, hardened Amharic JSON extraction, and a local educational fallback mode.
- **Voice Input (STT) & Neural Audio Playback (TTS)**:
  - Browser `MediaRecorder` capture with a live recording indicator and timer (`/api/v1/assistant/voice`).
  - Self-hosted **Ethio-ASR** (`badrex/Ethio-ASR-amharic`) locally, plus **Gemini audio transcription** and **Addis AI / Web Speech** fallbacks for lightweight cloud deployments.
  - Content-aware markdown/symbol preprocessing and chunked audio playback via **Addis AI Voices 2**, **Edge Neural TTS** (`edge-tts`), and **Meta MMS-TTS** for local languages without falling back to English pronunciation.
- **Screenshot & Error Analysis**:
  - Validated screenshot uploads (`PNG`, `JPEG`, `WebP`, up to `5 MB`) powered by native Gemini `generateContent` vision analysis with multi-model fallback.
- **Interactive Tutor Workspace**:
  - Full-featured composer toolbar with **Undo / Redo**, clipboard actions, saved drafts, `ArrowUp` previous prompt recall, message **Edit**, **Copy**, and a **Social Share Modal**, plus thumbs-up / thumbs-down **Learner Feedback** notes.
- **Topics, Quizzes & Personal Learning Dashboard**:
  - Curated technology learning modules, interactive quizzes, mastery progress tracking, conversation history, quiz attempt history, and personalized next-step recommendations.
- **Public Contact System, Admin Control Panel & Analytics Dashboard**:
  - Public **About Us** and **Contact Us** pages with database-backed message submission, spam/duplicate guards, per-minute rate limiting, and customizable footer/contact metadata (`CONTACT_*` / `SOCIAL_*`).
  - **Admin Panel**: Role-guarded management for **Contact Inbox** (`New` / `Read` / `Resolved` filters + sender context + `Reply via Email`), **Learner Feedback** review (`Unreviewed` / `Helpful` / `Needs Work` + `"Accept & Mark Reviewed"`), user roles, language toggles, and curated educational resources.
  - **Real-Time Analytics Dashboard**: DAU/WAU/MAU metrics, session deduplication, cohort retention, feature and language distribution, custom date range filtering, live activity stream, and CSV export.
- **Responsive UI & Theme Toggle**:
  - Unified Indigo (`#4F46E5`) button and brand palette with **Light (White)** and **Soft Black (`#111111`)** themes (`ThemeToggle`), collapsible desktop sidebar, and slide-over mobile navigation drawers across all public, learner, and admin views.

---

## What's New Since the Initial Version

SkillVolt began as a bilingual (`en` / `am`) MVP with basic chat, image upload, Web Speech voice input, topics/quizzes, SQLite storage, and optional email/password JWT login. Since that initial release, the platform has evolved with:

### 1. Security & Mandatory Google Authentication
- Replaced optional password/JWT login and browser `localStorage` tokens with mandatory **Google OAuth 2.0 + OpenID Connect** (`google_auth.py`), PKCE, server-side `state`/`nonce` validation, and `HttpOnly` session + CSRF cookies.
- Added safe schema migrations (`migrations.py`) linking `google_sub`, profile picture, and login timestamps while preserving historical learner records without unsafe email merging.
- Added optional Google Admin bootstrap (`ADMIN_EMAIL` / `ADMIN_GOOGLE_SUB`) checked after verified Google login and enforced backend authentication guards on every protected API endpoint.

### 2. Expanded Ethiopian Languages & AI Resilience
- Expanded active platform UI translations (`translations.js`) and learning support from 2 languages (`en`, `am`) to **6 languages** (`en`, `am`, `om`, `ti`, `so`, `sid`), including language-specific Mixed technical term modes.
- Integrated **Addis AI** (`ADDIS_API_KEY`) for Ethiopian languages, switched Gemini to `gemini-3.8-flash` with native vision `generateContent`, added automatic fallback chains + transient `429`/`502`/`503` retries, strict technology-topic enforcement, and robust Amharic JSON extraction.

### 3. Upgraded Speech-to-Text (STT) & Text-to-Speech (TTS)
- Added `MediaRecorder` live recording indicator and duration timer with server-side `/assistant/voice` routing.
- Added **Gemini audio transcription fallback** alongside **Ethio-ASR** so voice input works even on lightweight cloud hosts without PyTorch installed.
- Added **Addis AI Voices 2** stream synthesis, **Microsoft Edge Neural TTS**, and **Meta MMS-TTS**, plus math/markdown speech preprocessing and chunked playback so local Ethiopian languages retain native voices.

### 4. Tutor Productivity, Public Pages & Feedback Loop
- Added `TextEditorToolbar` (`useTextEditor`), draft persistence, inline prompt editing, `ArrowUp` prompt history recall, and `ShareModal` social sharing on conversations and tutor answers.
- Added thumbs-up / thumbs-down + optional note feedback submission tied directly to messages and topics.
- Added public **About Us** (`AboutPage`), **Contact Us** (`ContactPage` + rate-limited `/api/v1/contact`), and **Footer** components with environment-configurable team contact links.

### 5. Admin Workflows, Analytics & Personalized Dashboard
- Built the **Analytics Dashboard** (`AnalyticsDashboard.jsx` & `analytics_service.py`) featuring real-time learner activity, retention cohorts, language/feature breakdowns, date presets, and CSV export.
- Built the **Admin Contact Inbox** and **Learner Feedback Review** workflows inside `AdminPanel.jsx` (`Accept & Mark Reviewed`, status filters, sender metadata, and email reply links).
- Expanded the **Learning Dashboard** (`Dashboard.jsx`) with topic mastery tracking, quiz score history, personalized topic recommendations (`recommendations.py`), and one-click lesson continuation.

### 6. Responsive Design, Unified Theme & Cloud Production Packaging
- Rebuilt navigation across public pages, Tutor, Topics & Quizzes, Dashboard, and Admin Panel with mobile slide-over drawers and full-width responsive layouts.
- Added the persistent **White / Soft Black (`#111111`)** theme switcher (`ThemeToggle` + `index.css`).
- Unified all primary buttons, active tabs, and brand badges to consistent **Indigo (`#4F46E5`)** and removed decorative `Sparkles` icons across the UI.
- Added single-service FastAPI SPA static serving + history fallback for **Render + Neon PostgreSQL** (`render.yaml`, `DEPLOY.md`) alongside existing Docker Compose packaging.

---

## Architecture Overview

```text
SkillVolt/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # auth, assistant, conversations, learning, dashboard, contact, admin, analytics, users, languages
│   │   ├── core/            # Pydantic settings (.env) & cookie/CSRF security helpers
│   │   ├── db/              # SQLAlchemy models, automatic schema migrations, language/topic seeding
│   │   └── services/        # ai_engine (Addis AI / Gemini / fallback), vision_service, speech_service, google_auth, analytics_service, recommendations
│   ├── tests/               # 30 pytest integration & security tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/      # LandingPage, LoginPage, AboutPage, ContactPage, LearningInterface, Dashboard, TopicsAndQuizzes, AdminPanel, AnalyticsDashboard, ShareModal, TextEditorToolbar, PublicNavbar, Footer, ThemeToggle
│   │   ├── hooks/           # useSpeech, useTextEditor
│   │   ├── i18n/            # Full translations for en, am, om, ti, so, sid
│   │   └── services/        # Cookie/CSRF-aware API client
│   └── vite.config.js       # Proxies /api and /health to FastAPI on 127.0.0.1:8899
├── .env.example
├── render.yaml
├── docker-compose.yml
└── DEPLOY.md
```

---

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Key settings in `.env`:
- **Google OAuth 2.0 (required for sign-in):**
  ```bash
  GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
  GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
  GOOGLE_REDIRECT_URI=http://localhost:5173/api/v1/auth/google/callback
  FRONTEND_URL=http://localhost:5173
  ```
  In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials), add `http://localhost:5173` to **Authorized JavaScript origins** and `http://localhost:5173/api/v1/auth/google/callback` to **Authorized redirect URIs**.
- **AI Providers (optional — falls back to Local Educational Mode if unset):**
  ```bash
  LLM_PROVIDER=auto
  ADDIS_API_KEY=your-addis-ai-key        # Recommended for Ethiopian local languages
  GEMINI_API_KEY=your-google-ai-studio-key
  GEMINI_MODEL=gemini-3.8-flash
  ```
  `LLM_API_KEY` (OpenRouter / OpenAI-compatible) is also supported as a fallback.
- **Optional Admin & Public Contact Config:** Set `ADMIN_EMAIL` / `ADMIN_GOOGLE_SUB` to promote an account on verified Google login, and `CONTACT_*` / `SOCIAL_*` to populate Contact Us and Footer details.

### 2. Backend (FastAPI)
Run on port `8899` so Vite's dev proxy (`frontend/vite.config.js`) connects automatically:

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8899 --reload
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

### 5. Optional Local Ethio-ASR Setup (Self-Hosted Voice Input)
Use the CPU PyTorch wheel index to avoid a multi-GB CUDA download (requires system `ffmpeg`):

```bash
.venv/bin/pip install -r backend/requirements-asr.txt \
  --index-url https://download.pytorch.org/whl/cpu \
  --extra-index-url https://pypi.org/simple
```

The first Amharic voice request downloads `badrex/Ethio-ASR-amharic` (or configure a lighter model such as `ASR_MODEL_ID=b1n1yam/shook-tiny-amharic-600hr`). When local ASR dependencies are omitted (such as free cloud tiers with `ASR_ENABLED=false`), SkillVolt uses Gemini audio transcription / browser speech fallbacks.

### 6. Production Deployment
See [`DEPLOY.md`](DEPLOY.md) and [`render.yaml`](render.yaml) for **Render + Neon PostgreSQL** deployment, production Google OAuth callback setup, and secrets management, or run via Docker Compose:

```bash
docker compose up --build
```
