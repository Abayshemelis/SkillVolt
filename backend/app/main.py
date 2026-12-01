"""FastAPI application entry point for SkillVolt."""

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1 import admin, analytics, assistant, auth, contact, conversations, dashboard, languages, learning, users
from app.core.config import get_settings
from app.db.database import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.is_production and settings.secret_key.startswith("skillvolt-dev-secret"):
        raise RuntimeError(
            "Refusing to start: set a strong SECRET_KEY before running in production."
        )
    init_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="SkillVolt: A Multilingual AI-Powered Technology Learning Assistant",
        lifespan=lifespan,
    )

    cors_origins = list(settings.cors_origin_list)
    if (
        settings.effective_frontend_url
        and cors_origins != ["*"]
        and settings.effective_frontend_url not in cors_origins
    ):
        cors_origins.append(settings.effective_frontend_url)
    allow_credentials = True
    # Browsers reject Allow-Credentials with wildcard origins
    if cors_origins == ["*"]:
        allow_credentials = False

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=allow_credentials,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.api_v1_prefix
    app.include_router(auth.router, prefix=prefix)
    app.include_router(users.router, prefix=prefix)
    app.include_router(languages.router, prefix=prefix)
    app.include_router(assistant.router, prefix=prefix)
    app.include_router(conversations.router, prefix=prefix)
    app.include_router(learning.router, prefix=prefix)
    app.include_router(dashboard.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)
    app.include_router(analytics.router, prefix=prefix)
    app.include_router(contact.router, prefix=prefix)

    @app.get("/health")
    def health_check():
        llm = settings.resolve_llm()
        return {
            "status": "ok",
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.environment,
            "ai_provider": llm["provider"],
            "ai_model": llm["model"] if llm["api_key"] else None,
            "ai_provider_configured": bool(llm["api_key"]),
            "google_oauth_configured": settings.google_oauth_configured,
        }

    # Serve built React frontend in single-service deployments (e.g. Render)
    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if (frontend_dist / "index.html").is_file():
        assets_dir = frontend_dist / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path == "api":
                raise HTTPException(status_code=404, detail="Not Found")
            candidate = frontend_dist / full_path
            if full_path and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(frontend_dist / "index.html")

    return app


app = create_app()

