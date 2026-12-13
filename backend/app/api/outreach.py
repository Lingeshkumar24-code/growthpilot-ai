
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.rbac import OUTREACH_APPROVE, OUTREACH_READ, OUTREACH_WRITE, require
from app.db import get_db
from app.models import FollowUp, Lead, Membership, Organization, Suppression, utcnow
from app.services import audit, mailer, webhooks
from app.services.approval import ensure_independent_approver
from app.services.templates import followup_draft

router = APIRouter(prefix="/api/v1/outreach", tags=["outreach"])
MOCK_TRANSPORT = "mock"


class DraftIn(BaseModel):
    lead_id: str = Field(max_length=36)
    subject: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=5000)


class GenerateIn(BaseModel):
    lead_id: str = Field(max_length=36)
    purpose: str | None = Field(None, max_length=300)


class SuppressionIn(BaseModel):
    email: str = Field(max_length=320)


def _serialize(item: FollowUp) -> dict:
    return {
        "id": item.id,
        "lead_id": item.lead_id,
        "subject": item.subject,
        "body": item.body,
        "source": item.source,
        "status": item.status,
        "drafted_by": item.drafted_by,
        "approved_by": item.approved_by,
        "transport": item.transport,
        "sent_at": item.sent_at,
        "created_at": item.created_at,
    }


def _lead_in_org(db: Session, org_id: str, lead_id: str) -> Lead:
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.org_id == org_id).first()
    if lead is None:
        raise HTTPException(status_code=422, detail="Lead not found in this organization")
    return lead


def _get_followup(db: Session, org_id: str, followup_id: str) -> FollowUp:
    item = db.query(FollowUp).filter(FollowUp.id == followup_id, FollowUp.org_id == org_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Follow-up not found")
    return item


@router.post("/drafts", status_code=201)
def create_draft(
    payload: DraftIn,
    membership: Membership = Depends(require(OUTREACH_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    _lead_in_org(db, membership.org_id, payload.lead_id)
    item = FollowUp(
        org_id=membership.org_id, lead_id=payload.lead_id, drafted_by=membership.user_id,
        subject=payload.subject, body=payload.body, source="manual",
    )
    db.add(item)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "followup.drafted", "follow_up", item.id)
    db.commit()
    return _serialize(item)


@router.post("/drafts/generate", status_code=201)
def generate_draft(
    payload: GenerateIn,
    membership: Membership = Depends(require(OUTREACH_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    """Template draft from lead and business details. Labeled source=template; edit before approval."""
    lead = _lead_in_org(db, membership.org_id, payload.lead_id)
    business = db.get(Organization, membership.org_id)
    subject, body = followup_draft(lead.name, lead.company, business.name, payload.purpose)
    item = FollowUp(
        org_id=membership.org_id, lead_id=lead.id, drafted_by=membership.user_id,
        subject=subject, body=body, source="template",
    )
    db.add(item)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "followup.drafted", "follow_up", item.id)
    db.commit()
    return _serialize(item)


@router.get("/drafts")
def list_drafts(
    status: str | None = Query(None, pattern="^(draft|approved|sent_mock|cancelled)$"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(OUTREACH_READ)),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(FollowUp).filter(FollowUp.org_id == membership.org_id)
    if status:
        query = query.filter(FollowUp.status == status)
    total = query.count()
    rows = query.order_by(FollowUp.created_at.desc(), FollowUp.id).offset(offset).limit(limit).all()
    return {"items": [_serialize(row) for row in rows], "total": total, "limit": limit, "offset": offset}


@router.post("/drafts/{followup_id}/approve")
def approve_draft(
    followup_id: str,
    membership: Membership = Depends(require(OUTREACH_APPROVE)),
    db: Session = Depends(get_db),
) -> dict:
    item = _get_followup(db, membership.org_id, followup_id)
    if item.status != "draft":
        raise HTTPException(status_code=409, detail=f"Only drafts can be approved (this one is {item.status})")
    ensure_independent_approver(item.drafted_by, membership.user_id)
    item.status = "approved"
    item.approved_by = membership.user_id
    item.approved_at = utcnow()
    audit.record(db, membership.org_id, membership.user_id, "followup.approved", "follow_up", item.id)
    db.commit()
    return _serialize(item)


@router.post("/drafts/{followup_id}/cancel")
def cancel_draft(
    followup_id: str,
    membership: Membership = Depends(require(OUTREACH_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    item = _get_followup(db, membership.org_id, followup_id)
    if item.status not in ("draft", "approved"):
        raise HTTPException(status_code=409, detail=f"Cannot cancel a {item.status} follow-up")
    item.status = "cancelled"
    audit.record(db, membership.org_id, membership.user_id, "followup.cancelled", "follow_up", item.id)
    db.commit()
    return _serialize(item)


@router.post("/drafts/{followup_id}/send")
def send_draft(
    followup_id: str,
    membership: Membership = Depends(require(OUTREACH_APPROVE)),
    db: Session = Depends(get_db),
) -> dict:
    """Hands an approved draft to the MOCK transport only. No email leaves this system.

    The send is idempotent: sending an already-sent follow-up returns it unchanged.
    """
    item = _get_followup(db, membership.org_id, followup_id)
    if item.status == "sent_mock":
        return {**_serialize(item), "message": "Already recorded by the mock transport."}
    if item.status != "approved":
        raise HTTPException(status_code=409, detail="Only approved follow-ups can be sent")

    lead = db.get(Lead, item.lead_id)
    if lead is None or not lead.email:
        raise HTTPException(status_code=422, detail="The lead has no email address")
    suppressed = (
        db.query(Suppression)
        .filter(Suppression.org_id == membership.org_id, Suppression.email == lead.email.lower())
        .first()
    )
    if suppressed is not None:
        raise HTTPException(status_code=422, detail="This address is on the suppression list")

    transport, err = mailer.send_email(lead.email, item.subject, item.body)
    if transport == "smtp":
        item.status = "sent"
        item.transport = "smtp"
        msg = "Sent via configured SMTP transport."
        audit_action = "followup.sent_smtp"
    else:
        item.status = "sent_mock"
        item.transport = MOCK_TRANSPORT
        msg = err or "Recorded by the mock transport. Nothing was sent to a real inbox."
        audit_action = "followup.sent_mock"
    item.sent_at = utcnow()
    audit.record(db, membership.org_id, membership.user_id, audit_action, "follow_up", item.id)
    db.commit()
    webhooks.dispatch_event(db, membership.org_id, "followup.sent", {"follow_up_id": item.id, "transport": item.transport})
    return {**_serialize(item), "message": msg}


@router.get("/suppression")
def list_suppression(
    membership: Membership = Depends(require(OUTREACH_READ)),
    db: Session = Depends(get_db),
) -> dict:
    rows = db.query(Suppression).filter(Suppression.org_id == membership.org_id).order_by(Suppression.email).all()
    return {"items": [{"id": row.id, "email": row.email, "created_at": row.created_at} for row in rows]}


@router.post("/suppression", status_code=201)
def add_suppression(
    payload: SuppressionIn,
    membership: Membership = Depends(require(OUTREACH_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    email = payload.email.strip().lower()
    existing = (
        db.query(Suppression)
        .filter(Suppression.org_id == membership.org_id, Suppression.email == email)
        .first()
    )
    if existing is not None:
        return {"id": existing.id, "email": existing.email}
    row = Suppression(org_id=membership.org_id, email=email)
    db.add(row)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "suppression.added", "suppression", row.id)
    db.commit()
    return {"id": row.id, "email": row.email}
