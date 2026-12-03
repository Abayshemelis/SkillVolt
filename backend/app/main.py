"""FastAPI application entry point for SkillVolt."""

from contextlib import asynccontextmanager
import html
import json
from pathlib import Path
import re
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.v1 import (
    admin,
    analytics,
    assistant,
    auth,
    contact,
    conversations,
    dashboard,
    languages,
    learning,
    notifications,
    users,
)
from app.core.config import Settings, get_settings
from app.db.database import init_db

_PUBLIC_SEO_PATHS = frozenset({"/", "/about", "/features", "/contact"})
_PUBLIC_STATIC_ASSETS = frozenset({"/favicon.ico", "/favicon.svg", "/og-image.png"})
_PUBLIC_CRAWLABLE_PATHS = _PUBLIC_SEO_PATHS | frozenset({"/robots.txt", "/sitemap.xml"}) | _PUBLIC_STATIC_ASSETS
_KNOWN_SPA_PATHS = frozenset(
    {"/", "/about", "/features", "/contact", "/login", "/learn", "/topics", "/dashboard", "/admin"}
)
_VALID_HOST_RE = re.compile(r"^[A-Za-z0-9.-]+(?::\d{1,5})?$")
_RE_TITLE_TAG = re.compile(r"<title>.*?</title>\s*", re.IGNORECASE | re.DOTALL)
_RE_META_DESC = re.compile(r'<meta\s+name=["\']description["\'][^>]*>\s*', re.IGNORECASE | re.DOTALL)
_RE_META_ROBOTS = re.compile(r'<meta\s+name=["\']robots["\'][^>]*>\s*', re.IGNORECASE | re.DOTALL)

_PUBLIC_PAGE_META = {
    "/": {
        "title": "SkillVolt — Multilingual AI-Powered Technology Learning",
        "description": (
            "Learn technology clearly in Amharic, English, Afaan Oromo, Tigrinya, Somali, "
            "and Sidama through text, voice, and screenshots with SkillVolt."
        ),
        "schema_type": "WebPage",
        "heading": "Learn technology through clear, friendly conversations",
        "summary": (
            "SkillVolt is a multilingual AI-powered technology learning platform supporting Amharic, "
            "English, Afaan Oromo, Tigrinya, Somali, and Sidama via adaptive text explanations, "
            "voice input, spoken audio playback, and screenshot error analysis."
        ),
    },
    "/about": {
        "title": "About SkillVolt — Multilingual AI Tech Learning Platform",
        "description": (
            "Discover SkillVolt's mission to remove language barriers in technology education "
            "with accessible, interactive AI tutoring and Ethiopian language support."
        ),
        "schema_type": "AboutPage",
        "heading": "Making technology learning accessible, interactive, and multilingual",
        "summary": (
            "SkillVolt empowers learners across Ethiopian and international languages with "
            "adaptive explanations, voice interaction, and structured practice."
        ),
    },
    "/features": {
        "title": "SkillVolt Features — AI Tutor, Voice Input, TTS & Screenshot Help",
        "description": (
            "Explore SkillVolt features: adaptive Beginner-to-Advanced AI explanations, voice input, "
            "read-aloud audio playback, screenshot analysis, quizzes, and 6-language support."
        ),
        "schema_type": "WebPage",
        "heading": "Everything you need to learn technology in your language",
        "summary": (
            "Ask questions by typing, speaking, or uploading screenshots. Customize Beginner, "
            "Intermediate, or Advanced depth and practice with interactive quizzes."
        ),
    },
    "/contact": {
        "title": "Contact SkillVolt — Team Support & Feedback",
        "description": (
            "Contact the SkillVolt team for learning support, language feedback, accessibility "
            "questions, or educational partnerships."
        ),
        "schema_type": "ContactPage",
        "heading": "Get in touch with the SkillVolt team",
        "summary": (
            "Send questions, multilingual feedback, or partnership inquiries directly to the "
            "SkillVolt team using our public contact page."
        ),
    },
}
_PRIVATE_PAGE_TITLES = {
    "/login": "Sign In — SkillVolt",
    "/learn": "AI Tech Tutor — SkillVolt",
    "/topics": "Topics & Quizzes — SkillVolt",
    "/dashboard": "Learning Dashboard — SkillVolt",
    "/admin": "Admin Workspace — SkillVolt",
}


def _build_public_json_ld(origin: str, path: str, title: str, desc: str, schema_type: str) -> str:
    canonical_url = f"{origin}{path}"
    data = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "EducationalOrganization",
                "name": "SkillVolt",
                "url": f"{origin}/",
                "logo": f"{origin}/favicon.svg",
                "description": "Multilingual AI-powered technology learning assistant.",
            },
            {
                "@type": "WebSite",
                "name": "SkillVolt",
                "url": f"{origin}/",
                "inLanguage": ["en", "am", "om", "ti", "so", "sid"],
            },
            {
                "@type": schema_type,
                "name": title,
                "description": desc,
                "url": canonical_url,
                "isPartOf": {"@type": "WebSite", "url": f"{origin}/"},
            },
        ],
    }
    return json.dumps(data, ensure_ascii=False).replace("</", "<\\/")


def _render_spa_html(base_html: str, request: Request, norm_path: str, settings: Settings) -> str:
    """Inject route-accurate SEO metadata on public pages and strict noindex directives on private routes."""
    cleaned = _RE_TITLE_TAG.sub("", base_html)
    cleaned = _RE_META_DESC.sub("", cleaned)
    cleaned = _RE_META_ROBOTS.sub("", cleaned)

    public_meta = _PUBLIC_PAGE_META.get(norm_path)
    if public_meta:
        origin = _resolve_canonical_origin(request, settings).rstrip("/")
        canonical_url = f"{origin}{norm_path}"
        title = public_meta["title"]
        desc = public_meta["description"]
        og_image = f"{origin}/og-image.png"
        json_ld = _build_public_json_ld(
            origin, norm_path, title, desc, public_meta["schema_type"]
        )

        verification_tag = ""
        gsc_code = (settings.google_site_verification or "").strip()
        if gsc_code:
            verification_tag = (
                f'\n    <meta name="google-site-verification" '
                f'content="{html.escape(gsc_code, quote=True)}" />'
            )

        esc_title = html.escape(title, quote=True)
        esc_desc = html.escape(desc, quote=True)
        esc_url = html.escape(canonical_url, quote=True)
        esc_img = html.escape(og_image, quote=True)

        head_block = (
            f"    <title>{esc_title}</title>\n"
            f'    <meta name="description" content="{esc_desc}" />\n'
            '    <meta name="robots" content="index, follow" />\n'
            f'    <link rel="canonical" href="{esc_url}" />\n'
            f'    <meta property="og:type" content="website" />\n'
            f'    <meta property="og:site_name" content="SkillVolt" />\n'
            f'    <meta property="og:title" content="{esc_title}" />\n'
            f'    <meta property="og:description" content="{esc_desc}" />\n'
            f'    <meta property="og:url" content="{esc_url}" />\n'
            f'    <meta property="og:image" content="{esc_img}" />\n'
            '    <meta property="og:image:alt" content="SkillVolt Multilingual AI Technology Learning Platform" />\n'
            '    <meta name="twitter:card" content="summary_large_image" />\n'
            f'    <meta name="twitter:title" content="{esc_title}" />\n'
            f'    <meta name="twitter:description" content="{esc_desc}" />\n'
            f'    <meta name="twitter:image" content="{esc_img}" />'
            f"{verification_tag}\n"
            f'    <script type="application/ld+json">{json_ld}</script>\n'
        )
        cleaned = cleaned.replace("</head>", f"{head_block}  </head>", 1)

        fallback_body = (
            '<div id="root">'
            '<main style="max-width:760px;margin:40px auto;padding:0 20px;font-family:Inter,sans-serif;color:#0F172A">'
            f"<h1>{html.escape(public_meta['heading'])}</h1>"
            f"<p>{html.escape(public_meta['summary'])}</p>"
            '<nav aria-label="SkillVolt public navigation">'
            '<a href="/">Home</a> · '
            '<a href="/about">About Us</a> · '
            '<a href="/features">Features</a> · '
            '<a href="/contact">Contact Us</a>'
            "</nav>"
            "</main>"
            "</div>"
        )
        cleaned = cleaned.replace('<div id="root"></div>', fallback_body, 1)
        return cleaned

    private_title = _PRIVATE_PAGE_TITLES.get(norm_path, "Page Not Found — SkillVolt")
    head_block = (
        f"    <title>{html.escape(private_title, quote=True)}</title>\n"
        '    <meta name="robots" content="noindex, nofollow, noarchive" />\n'
    )
    return cleaned.replace("</head>", f"{head_block}  </head>", 1)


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


def _install_security_and_seo_middleware(app: FastAPI) -> None:
    """Attach a zero-buffering pure ASGI middleware for security and SEO headers."""

    class _SecurityAndSeoHeadersMiddleware:
        def __init__(self, asgi_app: ASGIApp) -> None:
            self.asgi_app = asgi_app

        async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
            if scope["type"] != "http":
                await self.asgi_app(scope, receive, send)
                return

            norm_path = (scope.get("path") or "/").rstrip("/") or "/"
            is_api_or_ops = (
                norm_path == "/api"
                or norm_path.startswith("/api/")
                or norm_path in {"/health", "/docs", "/redoc", "/openapi.json"}
            )
            is_static_asset = norm_path.startswith("/assets/") or norm_path in _PUBLIC_STATIC_ASSETS

            async def send_with_headers(message: Message) -> None:
                if message["type"] == "http.response.start":
                    headers = MutableHeaders(scope=message)
                    headers.setdefault("X-Content-Type-Options", "nosniff")
                    headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
                    headers.setdefault("X-Frame-Options", "DENY")
                    headers.setdefault(
                        "Permissions-Policy",
                        "microphone=(self), camera=(), geolocation=(), payment=()",
                    )
                    if is_api_or_ops or (
                        norm_path not in _PUBLIC_CRAWLABLE_PATHS and not is_static_asset
                    ):
                        headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
                        headers.setdefault("Cache-Control", "no-store, private")
                await send(message)

            await self.asgi_app(scope, receive, send_with_headers)

    app.add_middleware(_SecurityAndSeoHeadersMiddleware)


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
    _install_security_and_seo_middleware(app)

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
    app.include_router(notifications.router, prefix=prefix)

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
            "Allow: /features",
            "Allow: /contact",
            "Allow: /assets/",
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
            (f"{origin}/features", "0.9", "weekly"),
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
        base_index_html = (frontend_dist / "index.html").read_text(encoding="utf-8")
        assets_dir = frontend_dist / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(request: Request, full_path: str):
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
            html_payload = _render_spa_html(base_index_html, request, norm_path, settings)
            return HTMLResponse(content=html_payload, status_code=status_code)

    return app


app = create_app()

