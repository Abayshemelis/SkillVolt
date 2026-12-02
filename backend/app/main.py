"""FastAPI application entry point for SkillVolt."""

from contextlib import asynccontextmanager
import html
from pathlib import Path
import re
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1 import admin, analytics, assistant, auth, contact, conversations, dashboard, languages, learning, users
from app.core.config import Settings, get_settings
from app.db.database import init_db

_PUBLIC_SEO_PATHS = frozenset({"/", "/about", "/contact"})
_PUBLIC_CRAWLABLE_PATHS = frozenset({"/", "/about", "/contact", "/robots.txt", "/sitemap.xml"})
_KNOWN_SPA_PATHS = frozenset({"/", "/about", "/contact", "/login", "/learn", "/topics", "/dashboard", "/admin"})
_VALID_HOST_RE = re.compile(r"^[A-Za-z0-9.-]+(?::\d{1,5})?$")


def _resolve_canonical_origin(request: Request, settings: Settings) -> str:
    """Resolve safe public origin for robots.txt and sitemap.xml without trusting forged Host headers."""
    configured = settings.effective_frontend_url
    if configured:
        parsed_cfg = urlparse(configured)
        if settings.is_production or (
            parsed_cfg.hostname and parsed_cfg.hostname not in {"localhost", "127.0.0.1"}
        ):
            return configured

    raw_host = (request.headers.get("host") or request.url.netloc or "").strip()
    if raw_host and _VALID_HOST_RE.match(raw_host):
        hostname = raw_host.split(":", 1)[0].lower()
        allowed_hosts = {"localhost", "127.0.0.1", "testserver"}
        for origin in settings.cors_origin_list:
            parsed = urlparse(origin)
            if parsed.netloc:
                allowed_hosts.add(parsed.netloc.lower())
                if parsed.hostname:
                    allowed_hosts.add(parsed.hostname.lower())
        if raw_host.lower() in allowed_hosts or hostname in allowed_hosts:
            scheme = "https" if request.url.scheme.lower() == "https" else "http"
            return f"{scheme}://{raw_host}"

    return configured or "http://localhost:5173"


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
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=None if settings.is_production else "/openapi.json",
        lifespan=lifespan,
    )

    cors_origins = list(settings.cors_origin_list)
    if (
        settings.is_production
        and cors_origins == ["*"]
        and settings.effective_frontend_url
    ):
        cors_origins = [settings.effective_frontend_url]
    elif (
        settings.effective_frontend_url
        and cors_origins != ["*"]
        and settings.effective_frontend_url not in cors_origins
    ):
        cors_origins.append(settings.effective_frontend_url)
    allow_credentials = cors_origins != ["*"]

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=allow_credentials,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-CSRF-Token", "X-Session-Id"],
    )

    @app.middleware("http")
    async def security_and_seo_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault(
            "Permissions-Policy",
            "microphone=(self), camera=(), geolocation=(), payment=()",
        )

        norm_path = request.url.path.rstrip("/") or "/"
        is_api_or_ops = (
            norm_path == "/api"
            or norm_path.startswith("/api/")
            or norm_path in {"/health", "/docs", "/redoc", "/openapi.json"}
        )
        is_static_asset = norm_path.startswith("/assets/") or norm_path == "/favicon.ico"
        if is_api_or_ops:
            response.headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
            response.headers.setdefault("Cache-Control", "no-store, private")
        elif norm_path not in _PUBLIC_CRAWLABLE_PATHS and not is_static_asset:
            response.headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
            response.headers.setdefault("Cache-Control", "no-store, private")
        return response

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
            "ai_provider": llm["provider"],
            "ai_provider_configured": bool(llm["api_key"]),
            "google_oauth_configured": settings.google_oauth_configured,
        }

    @app.get("/robots.txt", response_class=PlainTextResponse, include_in_schema=False)
    def robots_txt(request: Request):
        origin = _resolve_canonical_origin(request, settings).rstrip("/")
        lines = [
            "User-agent: *",
            "Allow: /",
            "Allow: /about",
            "Allow: /contact",
            "Disallow: /api/",
            "Disallow: /learn",
            "Disallow: /topics",
            "Disallow: /dashboard",
            "Disallow: /admin",
            "Disallow: /login",
            "",
            f"Sitemap: {origin}/sitemap.xml",
        ]
        return PlainTextResponse("\n".join(lines) + "\n", media_type="text/plain; charset=utf-8")

    @app.get("/sitemap.xml", include_in_schema=False)
    def sitemap_xml(request: Request):
        origin = _resolve_canonical_origin(request, settings).rstrip("/")
        entries = [
            (f"{origin}/", "1.0", "weekly"),
            (f"{origin}/about", "0.8", "monthly"),
            (f"{origin}/contact", "0.7", "monthly"),
        ]
        url_nodes = "\n".join(
            f"  <url>\n    <loc>{html.escape(loc, quote=True)}</loc>\n    <changefreq>{freq}</changefreq>\n    <priority>{prio}</priority>\n  </url>"
            for loc, prio, freq in entries
        )
        body = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"{url_nodes}\n"
            "</urlset>\n"
        )
        return Response(content=body, media_type="application/xml; charset=utf-8")

    # Serve built React frontend in single-service deployments (e.g. Render)
    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if (frontend_dist / "index.html").is_file():
        frontend_dist_resolved = frontend_dist.resolve()
        assets_dir = frontend_dist / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            cleaned = full_path.strip("/")
            norm_path = f"/{cleaned}" if cleaned else "/"
            if norm_path.startswith("/api/") or norm_path in {"/api", "/docs", "/redoc", "/openapi.json"}:
                raise HTTPException(status_code=404, detail="Not Found")
            if any(part.startswith(".") for part in Path(cleaned).parts if cleaned):
                raise HTTPException(status_code=404, detail="Not Found")
            if cleaned:
                candidate = (frontend_dist / cleaned).resolve()
                if (
                    candidate.is_relative_to(frontend_dist_resolved)
                    and candidate.is_file()
                    and not candidate.name.endswith(".map")
                ):
                    return FileResponse(candidate)
            status_code = (
                status.HTTP_200_OK
                if norm_path in _KNOWN_SPA_PATHS
                else status.HTTP_404_NOT_FOUND
            )
            return FileResponse(frontend_dist / "index.html", status_code=status_code)

    return app


app = create_app()

