"""Integrations API: webhooks (n8n), CRM sync, and service status."""

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.rbac import LEADS_READ, LEADS_WRITE, MEMBERS_MANAGE, require
from app.db import get_db
from app.models import KnowledgeDocument, Lead, Membership, WebhookEndpoint
from app.services import activity, audit, llm, mailer, scraper, webhooks
from app.services.lead_scoring import score_lead

router = APIRouter(prefix="/api/v1/integrations", tags=["integrations"])


class WebhookIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=8, max_length=500)
    events: str = Field("lead.created,followup.approved", max_length=300)
    secret: str | None = Field(None, max_length=120)


class InboundLeadIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str | None = Field(None, max_length=320)
    company: str | None = Field(None, max_length=120)
    source: str | None = Field("webhook", max_length=64)
    notes: str | None = Field(None, max_length=2000)
    profile_fit: int | None = Field(None, ge=0, le=100)
    engagement: int | None = Field(None, ge=0, le=100)
    purchase_intent: int | None = Field(None, ge=0, le=100)
    budget_suitability: int | None = Field(None, ge=0, le=100)
    recent_activity: int | None = Field(None, ge=0, le=100)


class CrmSyncIn(BaseModel):
    leads: list[InboundLeadIn] = Field(min_length=1, max_length=100)


def _serialize_hook(hook: WebhookEndpoint) -> dict:
    return {
        "id": hook.id,
        "name": hook.name,
        "url": hook.url,
        "events": hook.events,
        "active": hook.active,
        "has_secret": bool(hook.secret),
        "created_at": hook.created_at,
    }


@router.get("/status")
def integration_status(
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    hook_count = db.query(WebhookEndpoint).filter(WebhookEndpoint.org_id == membership.org_id, WebhookEndpoint.active.is_(True)).count()
    doc_count = db.query(KnowledgeDocument).filter(KnowledgeDocument.org_id == membership.org_id).count()
    return {
        "llm": llm.provider_status(),
        "smtp_configured": mailer.smtp_configured(),
        "brightdata_configured": scraper.brightdata_configured(),
        "active_webhooks": hook_count,
        "knowledge_documents": doc_count,
    }


@router.get("/webhooks")
def list_webhooks(
    membership: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict:
    rows = db.query(WebhookEndpoint).filter(WebhookEndpoint.org_id == membership.org_id).all()
    return {"items": [_serialize_hook(r) for r in rows]}


@router.post("/webhooks", status_code=201)
def create_webhook(
    payload: WebhookIn,
    membership: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict:
    if not payload.url.startswith(("http://", "https://")):
        raise HTTPException(status_code=422, detail="Webhook URL must start with http:// or https://")
    hook = WebhookEndpoint(
        org_id=membership.org_id,
        name=payload.name.strip(),
        url=payload.url.strip(),
        events=payload.events.strip(),
        secret=payload.secret,
    )
    db.add(hook)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "webhook.created", "webhook_endpoint", hook.id)
    db.commit()
    return _serialize_hook(hook)


@router.delete("/webhooks/{webhook_id}", status_code=204)
def delete_webhook(
    webhook_id: str,
    membership: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> Response:
    hook = db.query(WebhookEndpoint).filter(WebhookEndpoint.id == webhook_id, WebhookEndpoint.org_id == membership.org_id).first()
    if hook is None:
        raise HTTPException(status_code=404, detail="Webhook not found")
    db.delete(hook)
    audit.record(db, membership.org_id, membership.user_id, "webhook.deleted", "webhook_endpoint", webhook_id)
    db.commit()
    return Response(status_code=204)


def _upsert_lead(db: Session, membership: Membership, item: InboundLeadIn) -> tuple[Lead, bool]:
    existing = None
    if item.email:
        existing = db.query(Lead).filter(Lead.org_id == membership.org_id, Lead.email == item.email.lower()).first()
    factors = {
        "profile_fit": item.profile_fit,
        "engagement": item.engagement,
        "purchase_intent": item.purchase_intent,
        "budget_suitability": item.budget_suitability,
        "recent_activity": item.recent_activity,
    }
    scored = score_lead(factors) if any(v is not None for v in factors.values()) else None
    if existing is not None:
        existing.name = item.name.strip()
        if item.company is not None:
            existing.company = item.company
        if item.notes is not None:
            existing.notes = item.notes
        if scored:
            for k, v in factors.items():
                if v is not None:
                    setattr(existing, k, v)
            existing.score = scored["score"]
            existing.classification = scored["classification"]
        return existing, False

    lead = Lead(
        org_id=membership.org_id,
        name=item.name.strip(),
        email=item.email.lower() if item.email else None,
        company=item.company,
        source=item.source or "webhook",
        notes=item.notes,
        score=scored["score"] if scored else None,
        classification=scored["classification"] if scored else None,
        **factors,
    )
    db.add(lead)
    db.flush()
    activity.log_activity(db, lead, membership.user_id, "created", body=f"Source: {lead.source}")
    return lead, True


@router.post("/webhooks/inbound/lead", status_code=201)
def inbound_lead_webhook(
    payload: InboundLeadIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    lead, created = _upsert_lead(db, membership, payload)
    audit.record(db, membership.org_id, membership.user_id, "webhook.lead_inbound", "lead", lead.id)
    db.commit()
    webhooks.dispatch_event(db, membership.org_id, "lead.created" if created else "lead.updated", {"lead_id": lead.id, "name": lead.name, "score": lead.score})
    return {"id": lead.id, "name": lead.name, "score": lead.score, "classification": lead.classification, "created": created}


@router.post("/crm/sync")
def crm_sync(
    payload: CrmSyncIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    created_count = 0
    updated_count = 0
    for item in payload.leads:
        _, created = _upsert_lead(db, membership, item)
        if created:
            created_count += 1
        else:
            updated_count += 1
    audit.record(db, membership.org_id, membership.user_id, "crm.synced", "lead", None, {"created": created_count, "updated": updated_count})
    db.commit()
    return {"created": created_count, "updated": updated_count}
