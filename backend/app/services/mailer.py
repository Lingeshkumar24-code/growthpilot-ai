"""Email transport for approved follow-ups: uses SMTP (e.g. Gmail) when configured, else mock."""

from __future__ import annotations

import smtplib
from email.message import EmailMessage

from app.core.config import settings


def smtp_configured() -> bool:
    return bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)


def send_email(to_email: str, subject: str, body: str) -> tuple[str, str | None]:
    """Send an email if SMTP is configured. Returns (transport, error_or_none)."""
    if not smtp_configured():
        return "mock", None
    msg = EmailMessage()
    msg["From"] = settings.smtp_from or settings.smtp_user
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
            if settings.smtp_use_tls:
                server.starttls()
            server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return "smtp", None
    except Exception as exc:  # noqa: BLE001
        return "mock", f"SMTP delivery failed ({type(exc).__name__}); recorded as mock"
