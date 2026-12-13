"""Outbound webhook dispatcher for n8n and external CRM/automation targets."""

from __future__ import annotations

import hashlib
import hmac
import json

import httpx
from sqlalchemy.orm import Session

from app.models import WebhookEndpoint


def dispatch_event(
    db: Session,
    org_id: str,
    event: str,
    payload: dict,
    transport: httpx.BaseTransport | None = None,
) -> list[dict]:
    """Send an event to all active org webhooks subscribed to it. Never raises on delivery error."""
    hooks = (
        db.query(WebhookEndpoint)
        .filter(WebhookEndpoint.org_id == org_id, WebhookEndpoint.active.is_(True))
        .all()
    )
    results = []
    body = json.dumps({"event": event, "org_id": org_id, "data": payload}, default=str).encode("utf-8")
    for hook in hooks:
        subscribed = {e.strip() for e in hook.events.split(",") if e.strip()}
        if "*" not in subscribed and event not in subscribed:
            continue
        headers = {"Content-Type": "application/json", "X-GrowthPilot-Event": event}
        if hook.secret:
            sig = hmac.new(hook.secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
            headers["X-GrowthPilot-Signature"] = f"sha256={sig}"
        try:
            with httpx.Client(transport=transport, timeout=5.0) as client:
                resp = client.post(hook.url, content=body, headers=headers)
            results.append({"id": hook.id, "status": resp.status_code, "ok": resp.status_code < 400})
        except httpx.HTTPError as exc:
            results.append({"id": hook.id, "status": None, "ok": False, "error": type(exc).__name__})
    return results
