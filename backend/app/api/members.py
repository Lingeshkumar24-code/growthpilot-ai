from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.rbac import MEMBERS_MANAGE, MEMBERS_READ, ROLE_PERMISSIONS, require
from app.db import get_db
from app.models import Membership, User
from app.schemas import RoleChangeIn
from app.services import audit

router = APIRouter(prefix="/api/v1/members", tags=["members"])


def _owner_count(db: Session, org_id: str) -> int:
    return db.query(Membership).filter(Membership.org_id == org_id, Membership.role == "owner").count()


def _get_target(db: Session, org_id: str, membership_id: str) -> Membership:
    target = db.query(Membership).filter(Membership.id == membership_id, Membership.org_id == org_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="Member not found")
    return target


def _ensure_may_touch_owner(actor: Membership, target: Membership, new_role: str | None = None) -> None:
    involves_owner = target.role == "owner" or new_role == "owner"
    if involves_owner and actor.role != "owner":
        raise HTTPException(status_code=403, detail="Only owners can change owner roles")


@router.get("")
def list_members(
    membership: Membership = Depends(require(MEMBERS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    rows = (
        db.query(Membership, User)
        .join(User, User.id == Membership.user_id)
        .filter(Membership.org_id == membership.org_id)
        .order_by(User.name, Membership.id)
        .all()
    )
    return {
        "items": [
            {"membership_id": m.id, "user_id": u.id, "name": u.name, "email": u.email, "role": m.role}
            for m, u in rows
        ]
    }


@router.patch("/{membership_id}")
def change_role(
    membership_id: str,
    payload: RoleChangeIn,
    actor: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict:
    if payload.role not in ROLE_PERMISSIONS:
        raise HTTPException(status_code=422, detail="Unknown role")
    target = _get_target(db, actor.org_id, membership_id)
    _ensure_may_touch_owner(actor, target, payload.role)
    if target.role == "owner" and payload.role != "owner" and _owner_count(db, actor.org_id) <= 1:
        raise HTTPException(status_code=409, detail="Cannot demote the last owner")

    previous = target.role
    target.role = payload.role
    audit.record(
        db, actor.org_id, actor.user_id, "member.role_changed", "membership", target.id,
        {"from": previous, "to": payload.role},
    )
    db.commit()
    return {"membership_id": target.id, "role": target.role}


@router.delete("/{membership_id}", status_code=204)
def remove_member(
    membership_id: str,
    actor: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> Response:
    target = _get_target(db, actor.org_id, membership_id)
    _ensure_may_touch_owner(actor, target)
    if target.role == "owner" and _owner_count(db, actor.org_id) <= 1:
        raise HTTPException(status_code=409, detail="Cannot remove the last owner")

    previous = target.role
    audit.record(
        db, actor.org_id, actor.user_id, "member.removed", "membership", target.id, {"role": previous}
    )
    db.delete(target)
    db.commit()
    return Response(status_code=204)
