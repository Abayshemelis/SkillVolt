"""FastAPI application entry point for SkillVolt."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, assistant, auth, conversations, dashboard, languages, learning, users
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

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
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

    @app.get("/health")
    def health_check():
        return {
            "status": "ok",
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.environment,
            "ai_provider_configured": bool(settings.effective_api_key),
        }

    return app


app = create_app()

