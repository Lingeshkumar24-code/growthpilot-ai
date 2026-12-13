import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.rbac import CAMPAIGNS_READ, CAMPAIGNS_WRITE, require
from app.db import get_db
from app.models import Campaign, Membership
from app.schemas import CampaignIn
from app.services import audit
from app.services.allocation import allocate_budget
from app.services.approval import ensure_independent_approver
from app.services import llm

router = APIRouter(prefix="/api/v1/campaigns", tags=["campaigns"])


def _serialize(campaign: Campaign) -> dict:
    return {
        "id": campaign.id,
        "name": campaign.name,
        "product": campaign.product,
        "audience": campaign.audience,
        "objective": campaign.objective,
        "budget_cents": campaign.budget_cents,
        "currency": campaign.currency,
        "duration_days": campaign.duration_days,
        "channels": json.loads(campaign.channels),
        "allocation": json.loads(campaign.allocation),
        "strategy": json.loads(campaign.strategy),
        "status": campaign.status,
        "approved_by": campaign.approved_by,
        "created_at": campaign.created_at,
    }


def _get_campaign(db: Session, org_id: str, campaign_id: str) -> Campaign:
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.org_id == org_id).first()
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return campaign


@router.post("", status_code=201)
def create_campaign(
    payload: CampaignIn,
    membership: Membership = Depends(require(CAMPAIGNS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    """Creates a plan only. No money is committed or spent."""
    names = [channel.name.strip().lower() for channel in payload.channels]
    if len(set(names)) != len(names):
        raise HTTPException(status_code=422, detail="Channel names must be unique")
    weights = [channel.weight for channel in payload.channels]
    if sum(weights) != 100:
        raise HTTPException(status_code=422, detail=f"Channel weights must add up to 100 (they add up to {sum(weights)})")

    channels = [channel.model_dump() for channel in payload.channels]
    shares = allocate_budget(payload.budget_cents, weights)
    allocation = [{"name": c["name"], "weight": c["weight"], "amount_cents": s} for c, s in zip(channels, shares)]
    strategy, _reason = llm.generate_strategy(
        payload.name, payload.product, payload.audience, payload.objective, channels, payload.duration_days,
    )
    campaign = Campaign(
        org_id=membership.org_id, name=payload.name, product=payload.product, audience=payload.audience,
        objective=payload.objective, budget_cents=payload.budget_cents, currency=payload.currency,
        duration_days=payload.duration_days, channels=json.dumps(channels), allocation=json.dumps(allocation),
        strategy=json.dumps(strategy), created_by=membership.user_id,
    )
    db.add(campaign)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "campaign.created", "campaign", campaign.id)
    db.commit()
    return _serialize(campaign)


@router.get("")
def list_campaigns(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(CAMPAIGNS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(Campaign).filter(Campaign.org_id == membership.org_id)
    total = query.count()
    rows = query.order_by(Campaign.created_at.desc(), Campaign.id).offset(offset).limit(limit).all()
    return {"items": [_serialize(row) for row in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/{campaign_id}")
def get_campaign(
    campaign_id: str,
    membership: Membership = Depends(require(CAMPAIGNS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    return _serialize(_get_campaign(db, membership.org_id, campaign_id))


@router.post("/{campaign_id}/approve")
def approve_campaign(
    campaign_id: str,
    membership: Membership = Depends(require(CAMPAIGNS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    campaign = _get_campaign(db, membership.org_id, campaign_id)
    if campaign.status != "draft":
        raise HTTPException(status_code=409, detail=f"Only draft campaigns can be approved (this one is {campaign.status})")
    ensure_independent_approver(campaign.created_by, membership.user_id)
    campaign.status = "approved"
    campaign.approved_by = membership.user_id
    audit.record(db, membership.org_id, membership.user_id, "campaign.approved", "campaign", campaign.id)
    db.commit()
    return _serialize(campaign)
