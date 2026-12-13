import datetime as dt
from collections import Counter

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.rbac import ANALYTICS_READ, require
from app.db import get_db
from app.models import Campaign, ContentItem, FollowUp, Lead, Membership, Task
from app.services.lead_scoring import classify
from app.schemas import LeadStage
from typing import get_args

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])
STAGES = list(get_args(LeadStage))


def _percent(part: int, whole: int) -> float | None:
    """Percentage, or None when there is nothing to divide by."""
    if whole <= 0:
        return None
    return round(part * 100 / whole, 1)


@router.get("/summary")
def summary(
    start: dt.date | None = Query(None, alias="from"),
    end: dt.date | None = Query(None, alias="to"),
    membership: Membership = Depends(require(ANALYTICS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Metrics computed from stored records. Leads are filtered by creation date when a range is given.

    Conversion rate = won / (won + lost) for leads in the range. Null when neither exists.
    Stage counts reflect each lead's current stage, not the path it took.
    """
    org_id = membership.org_id
    lead_query = db.query(Lead).filter(Lead.org_id == org_id)
    if start:
        lead_query = lead_query.filter(Lead.created_at >= dt.datetime.combine(start, dt.time.min))
    if end:
        lead_query = lead_query.filter(Lead.created_at < dt.datetime.combine(end + dt.timedelta(days=1), dt.time.min))
    leads = lead_query.all()

    stage_counts = Counter(lead.stage for lead in leads)
    won, lost = stage_counts.get("won", 0), stage_counts.get("lost", 0)
    classes = Counter(classify(lead.score) if lead.score is not None else "unscored" for lead in leads)
    sources = Counter(lead.source or "unknown" for lead in leads)

    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    open_tasks = db.query(Task).filter(Task.org_id == org_id, Task.completed_at.is_(None)).all()
    overdue = sum(1 for task in open_tasks if task.due_at is not None and task.due_at.replace(tzinfo=None) < now)

    followups = db.query(FollowUp).filter(FollowUp.org_id == org_id).all()
    followup_counts = Counter(item.status for item in followups)

    campaigns = db.query(Campaign).filter(Campaign.org_id == org_id).all()
    content_items = db.query(ContentItem).filter(ContentItem.org_id == org_id).all()

    return {
        "range": {"from": start.isoformat() if start else None, "to": end.isoformat() if end else None},
        "leads": {
            "total": len(leads),
            "by_stage": {stage: stage_counts.get(stage, 0) for stage in STAGES},
            "by_classification": dict(classes),
            "conversion_rate_percent": _percent(won, won + lost),
            "sources": [{"source": name, "count": count} for name, count in sources.most_common()],
        },
        "tasks": {"open": len(open_tasks), "overdue": overdue},
        "outreach": {
            "drafts_awaiting_approval": followup_counts.get("draft", 0),
            "approved_not_sent": followup_counts.get("approved", 0),
            "recorded_by_mock_transport": followup_counts.get("sent_mock", 0),
            "note": "Mock transport only. No email is delivered by this system.",
        },
        "content": {
            "items": len(content_items),
            "approved": sum(1 for item in content_items if item.status == "approved"),
        },
        "campaigns": {
            "plans": len(campaigns),
            "approved": sum(1 for c in campaigns if c.status == "approved"),
            "planned_budget_cents": sum(c.budget_cents for c in campaigns),
            "note": "Planned budgets only. Nothing is spent by this system.",
        },
    }
