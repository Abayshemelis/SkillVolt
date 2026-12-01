# SkillVolt Deployment Guide

## Local development (SQLite)

```bash
cp .env.example .env
# set GEMINI_API_KEY=... for live AI answers

python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8001 --reload

cd frontend && npm install && npm run dev
```

Open `http://localhost:5173`.

---

## Render + Neon (recommended production)

One Render **Web Service** serves the FastAPI API and the built React app. Neon provides PostgreSQL.

### 1. Neon database

1. Create a project at [neon.tech](https://neon.tech).
2. Open **Dashboard → Connection details**.
3. Copy the connection string (looks like):

```text
postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require
```

SkillVolt auto-converts this to `postgresql+psycopg://...` and adds `sslmode=require` if missing.

### 2. Push code to GitHub

Repo: `https://github.com/Abayshemelis/SkillVolt`

```bash
git add -A
git status
git commit -m "Prepare Render + Neon deployment"
git push origin main
```

### 3. Create the Render service

**Option A — Blueprint (uses `render.yaml`)**

1. Go to [dashboard.render.com](https://dashboard.render.com)
2. **New → Blueprint**
3. Connect `Abayshemelis/SkillVolt`
4. Apply the blueprint

**Option B — Manual Web Service**

1. **New → Web Service** → select the repo
2. Settings:
   - **Runtime:** Python
   - **Build Command:**  
     `pip install -r backend/requirements.txt && cd frontend && npm install && npm run build`
   - **Start Command:**  
     `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`

### 4. Environment variables on Render

| Key | Value |
|-----|--------|
| `ENVIRONMENT` | `production` |
| `SECRET_KEY` | Generate (or `openssl rand -hex 32`) |
| `DATABASE_URL` | Neon connection string |
| `LLM_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | Your Google AI Studio key |
| `GEMINI_MODEL` | `gemini-2.0-flash` |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth Web Client Secret |
| `GOOGLE_REDIRECT_URI` | `https://YOUR-SERVICE.onrender.com/api/v1/auth/google/callback` |
| `FRONTEND_URL` | `https://YOUR-SERVICE.onrender.com` |
| `ASR_ENABLED` | `false` (Render free has no Ethio-ASR stack) |
| `CORS_ORIGINS` | `https://YOUR-SERVICE.onrender.com` |
| `PYTHON_VERSION` | `3.12.8` |
| `NODE_VERSION` | `22.12.0` |

Optional: `ADMIN_EMAIL` and/or `ADMIN_GOOGLE_SUB` to grant administrator role upon verified Google Sign-In.

### Google Cloud Console OAuth Setup

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure the **OAuth consent screen** (External/Internal), scopes `openid`, `email`, `profile`.
3. Create an **OAuth client ID** → **Web application**:
   - **Authorized JavaScript origins:**
     - Development: `http://localhost:5173`
     - Production: `https://YOUR-SERVICE.onrender.com`
   - **Authorized redirect URIs:**
     - Development: `http://localhost:5173/api/v1/auth/google/callback`
     - Production: `https://YOUR-SERVICE.onrender.com/api/v1/auth/google/callback`

### 5. Deploy & verify

After the first deploy succeeds, open:

- App: `https://skillvolt.onrender.com` (your real Render URL)
- Health: `https://YOUR-SERVICE.onrender.com/health`

You should see `"status":"ok"` and `"ai_provider":"gemini"` when the key is set.

> Free Render services sleep after idle time; the first request can take ~30–60s.

---

## Notes

- **Amharic voice (Ethio-ASR)** stays local-only; on Render, Amharic falls back to browser STT / text.
- Do **not** commit `.env` — secrets go only in the Render dashboard.
- Neon free tier is enough for demos; keep the connection string private.

## Docker (optional local production stack)

See `docker-compose.yml` for Postgres + nginx. Prefer Render + Neon for public demos.
