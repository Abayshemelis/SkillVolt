"""In-app notification persistence plus optional Telegram & Resend email alerts."""

from __future__ import annotations

import html
import logging
from typing import Optional

from fastapi import BackgroundTasks
import httpx
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.models import Notification

logger = logging.getLogger(__name__)

_ADMIN_KIND_EMOJIS = {
    "contact_submitted": "📩",
    "feedback_submitted": "💬",
    "user_registered": "🆕",
}


def _truncate(text: str, limit: int = 240) -> str:
    clean = " ".join(str(text or "").split()).strip()
    if len(clean) <= limit:
        return clean
    return clean[: limit - 3] + "..."


def dispatch_external_admin_alert(
    *,
    kind: str,
    title: str,
    body: str,
    target_section: str = "inbox",
    settings: Optional[Settings] = None,
) -> None:
    """Send optional Telegram Bot and/or Resend HTTPS email alert without raising."""
    cfg = settings or get_settings()
    if not (cfg.telegram_alerts_configured or cfg.email_alerts_configured):
        return

    icon = _ADMIN_KIND_EMOJIS.get(kind, "🔔")
    admin_url = f"{cfg.effective_frontend_url}/admin" if cfg.effective_frontend_url else "/admin"
    plain_message = f"{icon} SkillVolt Alert — {title}\n\n{body}\n\nOpen Admin Console ({target_section}): {admin_url}"

    if cfg.telegram_alerts_configured:
        bot_token = cfg.telegram_bot_token.strip()
        chat_id = cfg.telegram_chat_id.strip()
        try:
            resp = httpx.post(
                f"https://api.telegram.org/bot{bot_token}/sendMessage",
                json={
                    "chat_id": chat_id,
                    "text": plain_message,
                    "disable_web_page_preview": True,
                },
                timeout=4.0,
            )
            if resp.status_code >= 400:
                logger.warning("Telegram admin alert returned status %s", resp.status_code)
        except Exception as exc:
            logger.warning("Telegram admin alert failed: %s", exc.__class__.__name__)

    if cfg.email_alerts_configured:
        api_key = cfg.resend_api_key.strip()
        to_email = cfg.effective_alert_email_to
        from_email = (cfg.resend_from_email or "SkillVolt Alerts <onboarding@resend.dev>").strip()
        safe_title = html.escape(title)
        safe_body = html.escape(body)
        safe_url = html.escape(admin_url)
        html_body = (
            '<div style="font-family:Inter,Arial,sans-serif;max-width:560px;padding:16px;color:#0F172A">'
            f'<h2 style="margin:0 0 8px 0;font-size:16px;color:#4F46E5">{safe_title}</h2>'
            f'<p style="margin:0 0 14px 0;font-size:14px;line-height:1.5;color:#334155">{safe_body}</p>'
            f'<a href="{safe_url}" style="display:inline-block;padding:8px 14px;border-radius:8px;background:#4F46E5;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600">Open SkillVolt Admin</a>'
            "</div>"
        )
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": from_email,
                    "to": [to_email],
                    "subject": f"[SkillVolt] {title}",
                    "text": plain_message,
                    "html": html_body,
                },
                timeout=4.0,
            )
            if resp.status_code >= 400:
                logger.warning("Resend email alert returned status %s", resp.status_code)
        except Exception as exc:
            logger.warning("Resend email alert failed: %s", exc.__class__.__name__)


def notify_admin(
    db: Session,
    *,
    kind: str,
    title: str,
    body: str,
    target_section: str,
    reference_id: Optional[str] = None,
    background_tasks: Optional[BackgroundTasks] = None,
    commit: bool = False,
    settings: Optional[Settings] = None,
) -> Notification:
    """Persist an admin notification and schedule external Telegram/email alerts."""
    clean_title = _truncate(title, 180)
    clean_body = _truncate(body, 600)
    item = Notification(
        audience="admin",
        recipient_user_id=None,
        kind=kind,
        title=clean_title,
        body=clean_body,
        target_section=target_section,
        reference_id=reference_id,
    )
    db.add(item)
    if commit:
        db.commit()
    else:
        db.flush()

    cfg = settings or get_settings()
    if cfg.telegram_alerts_configured or cfg.email_alerts_configured:
        if background_tasks is not None:
            background_tasks.add_task(
                dispatch_external_admin_alert,
                kind=kind,
                title=clean_title,
                body=clean_body,
                target_section=target_section,
                settings=cfg,
            )
        else:
            dispatch_external_admin_alert(
                kind=kind,
                title=clean_title,
                body=clean_body,
                target_section=target_section,
                settings=cfg,
            )
    return item


def notify_learner_reply(
    db: Session,
    *,
    recipient_user_id: Optional[str],
    kind: str,
    title: str,
    body: str,
    target_section: str,
    reference_id: Optional[str] = None,
    commit: bool = False,
) -> Optional[Notification]:
    """Persist a notification for a specific signed-in learner when the team replies."""
    if not recipient_user_id:
        return None
    item = Notification(
        audience="user",
        recipient_user_id=recipient_user_id,
        kind=kind,
        title=_truncate(title, 180),
        body=_truncate(body, 600),
        target_section=target_section,
        reference_id=reference_id,
    )
    db.add(item)
    if commit:
        db.commit()
    else:
        db.flush()
    return item

