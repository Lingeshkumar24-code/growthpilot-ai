import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.rbac import AUDIT_READ, require
from app.db import get_db
from app.models import AuditLog, Membership

router = APIRouter(prefix="/api/v1/audit-logs", tags=["audit"])


@router.get("")
def list_audit_logs(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(AUDIT_READ)),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(AuditLog).filter(AuditLog.org_id == membership.org_id)
    total = query.count()
    rows = query.order_by(AuditLog.created_at.desc(), AuditLog.id).offset(offset).limit(limit).all()
    items = [
        {
            "id": row.id,
            "action": row.action,
            "entity_type": row.entity_type,
            "entity_id": row.entity_id,
            "actor_id": row.actor_id,
            "detail": json.loads(row.detail or "{}"),
            "created_at": row.created_at,
        }
        for row in rows
    ]
    return {"items": items, "total": total, "limit": limit, "offset": offset}
