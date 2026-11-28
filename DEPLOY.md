# SkillVolt Deployment Guide

## Local development (SQLite)

```bash
cp .env.example .env
# optional: set LLM_API_KEY and ADMIN_EMAIL / ADMIN_PASSWORD

python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload

cd frontend && npm install && npm run dev
```

Open `http://localhost:5173`.

## Production with Vercel + Neon (Serverless PostgreSQL)

1. **Create a Neon database** at [neon.tech](https://neon.tech) and copy its connection string (e.g. `postgresql://user:password@ep-xxx.aws.neon.tech/neondb?sslmode=require`).
   - [database.py](file:///home/amazi1075/Work/SkillVolt/backend/app/db/database.py) automatically converts `postgres://` / `postgresql://` to `postgresql+psycopg://` and enables `pool_pre_ping` + `pool_recycle=300`.
2. **Import the repository in Vercel** (the repo includes [vercel.json](file:///home/amazi1075/Work/SkillVolt/vercel.json), [api/index.py](file:///home/amazi1075/Work/SkillVolt/api/index.py), and root [requirements.txt](file:///home/amazi1075/Work/SkillVolt/requirements.txt)).
3. **Add Environment Variables in Vercel Project Settings**:
   - `DATABASE_URL`: your Neon connection string
   - `SECRET_KEY`: a long random secret (`openssl rand -hex 32`)
   - `ENVIRONMENT`: `production`
   - `LLM_API_KEY`: your OpenRouter/OpenAI key (optional; falls back to offline educational mode if unset)
   - `CORS_ORIGINS`: `https://your-project.vercel.app`
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: optional initial admin account
4. **Deploy** — Vercel builds `frontend/dist` and serves `/api/*` and `/health` via FastAPI.

## Production with Docker (PostgreSQL + HTTPS-ready reverse proxy)

1. Set secrets in a `.env` file next to `docker-compose.yml`:

```bash
SECRET_KEY=$(openssl rand -hex 32)
LLM_API_KEY=your-provider-key
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-strong-password
CORS_ORIGINS=https://your-domain.example
```

2. Start the stack:

```bash
docker compose up --build -d
```

- Frontend: `http://localhost:8080`
- Backend API: `http://localhost:8000`
- Postgres: `localhost:5432`

3. Put a TLS-terminating reverse proxy (Caddy, nginx, Traefik, or a cloud load balancer) in front of port `8080` so production traffic uses **HTTPS** (NFR-05).

## Production checklist

- [ ] `ENVIRONMENT=production`
- [ ] Strong unique `SECRET_KEY` (not the development default)
- [ ] `DATABASE_URL` points at PostgreSQL
- [ ] `CORS_ORIGINS` limited to your real frontend origins
- [ ] `LLM_API_KEY` configured (or accept local fallback mode for demos)
- [ ] Admin account created via `ADMIN_EMAIL` / `ADMIN_PASSWORD`
- [ ] HTTPS terminated at the edge proxy

## Admin access

After bootstrap, sign in with the admin email, then open **Admin Panel** from the landing page or learning sidebar.

## Amharic Ethio-ASR

CPU install (recommended if you have no NVIDIA GPU):

```bash
.venv/bin/pip install -r backend/requirements-asr.txt \
  --index-url https://download.pytorch.org/whl/cpu \
  --extra-index-url https://pypi.org/simple
```

Set in `.env`:

```bash
ASR_ENABLED=true
ASR_PROVIDER=ethio
ASR_MODEL_ID=badrex/Ethio-ASR-amharic
ASR_DEVICE=cpu   # or cuda
ASR_LANGUAGES=am
```

The first Amharic voice request loads the model (large download). For low-RAM hosts use:

```bash
ASR_MODEL_ID=b1n1yam/shook-tiny-amharic-600hr
```

Ensure `ffmpeg` is installed on the host.
