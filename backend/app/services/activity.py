"""Lead activity timeline entries (visible to the team, unlike the audit log)."""

from sqlalchemy.orm import Session

from app.models import Lead, LeadActivity


def log_activity(
    db: Session,
    lead: Lead,
    actor_id: str | None,
    kind: str,
    body: str | None = None,
    from_stage: str | None = None,
    to_stage: str | None = None,
) -> LeadActivity:
    entry = LeadActivity(
        org_id=lead.org_id,
        lead_id=lead.id,
        actor_id=actor_id,
        type=kind,
        body=body,
        from_stage=from_stage,
        to_stage=to_stage,
    )
    db.add(entry)
    return entry
