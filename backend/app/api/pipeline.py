from typing import get_args

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.rbac import LEADS_READ, require
from app.db import get_db
from app.models import Lead, Membership
from app.schemas import LeadStage

router = APIRouter(prefix="/api/v1/pipeline", tags=["pipeline"])
STAGES = list(get_args(LeadStage))
CARD_LIMIT = 50


@router.get("")
def get_pipeline(
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    org_id = membership.org_id
    counts = dict(
        db.query(Lead.stage, func.count(Lead.id))
        .filter(Lead.org_id == org_id)
        .group_by(Lead.stage)
        .all()
    )
    stages = []
    for stage in STAGES:
        cards = (
            db.query(Lead)
            .filter(Lead.org_id == org_id, Lead.stage == stage)
            .order_by(Lead.score.desc().nulls_last(), Lead.updated_at.desc(), Lead.id)
            .limit(CARD_LIMIT)
            .all()
        )
        stages.append(
            {
                "stage": stage,
                "count": counts.get(stage, 0),
                "leads": [
                    {
                        "id": lead.id,
                        "name": lead.name,
                        "company": lead.company,
                        "score": lead.score,
                        "classification": lead.classification,
                        "updated_at": lead.updated_at,
                    }
                    for lead in cards
                ],
            }
        )
    return {"stages": stages, "total": sum(counts.values())}
