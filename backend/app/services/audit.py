"""Audit trail writer.

Records who did what and when. Detail must contain field names and counts only,
never customer values such as names, emails or notes.
"""

import json

from sqlalchemy.orm import Session

from app.models import AuditLog


def record(
    db: Session,
    org_id: str,
    actor_id: str | None,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    detail: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            org_id=org_id,
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            detail=json.dumps(detail or {}, sort_keys=True),
        )
    )
