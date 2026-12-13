import datetime as dt
import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.rbac import MEMBERS_MANAGE, ROLE_PERMISSIONS, require
from app.db import get_db
from app.deps import get_current_user
from app.models import Invitation, Membership, User, utcnow
from app.schemas import AcceptInvitationIn, InvitationIn
from app.services import audit

router = APIRouter(prefix="/api/v1/invitations", tags=["invitations"])
INVITE_TTL = dt.timedelta(days=7)


def hash_token(token: str) -> str:
    """Only a hash of the invitation token is stored, so a database leak cannot be used to join orgs."""
    return hashlib.sha256(token.encode()).hexdigest()


def _aware(value: dt.datetime) -> dt.datetime:
    return value if value.tzinfo else value.replace(tzinfo=dt.timezone.utc)


def _is_pending(invitation: Invitation, now: dt.datetime) -> bool:
    return (
        invitation.accepted_at is None
        and invitation.revoked_at is None
        and _aware(invitation.expires_at) > now
    )


@router.post("", status_code=201)
def create_invitation(
    payload: InvitationIn,
    membership: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict:
    if payload.role not in ROLE_PERMISSIONS:
        raise HTTPException(status_code=422, detail="Unknown role")
    if payload.role == "owner" and membership.role != "owner":
        raise HTTPException(status_code=403, detail="Only owners can invite owners")

    email = payload.email.lower()
    already_member = (
        db.query(Membership)
        .join(User, User.id == Membership.user_id)
        .filter(Membership.org_id == membership.org_id, User.email == email)
        .first()
    )
    if already_member is not None:
        raise HTTPException(status_code=409, detail="This person is already a member")

    now = utcnow()
    pending = (
        db.query(Invitation)
        .filter(
            Invitation.org_id == membership.org_id,
            Invitation.email == email,
            Invitation.accepted_at.is_(None),
            Invitation.revoked_at.is_(None),
        )
        .all()
    )
    if any(_is_pending(item, now) for item in pending):
        raise HTTPException(status_code=409, detail="A pending invitation already exists for this email")

    token = secrets.token_urlsafe(32)
    invitation = Invitation(
        org_id=membership.org_id,
        email=email,
        role=payload.role,
        token_hash=hash_token(token),
        invited_by=membership.user_id,
        expires_at=now + INVITE_TTL,
    )
    db.add(invitation)
    db.flush()
    audit.record(
        db, membership.org_id, membership.user_id, "member.invited", "invitation", invitation.id,
        {"role": payload.role},
    )
    db.commit()
    # The raw token is returned once. Until email delivery exists, the inviter shares it.
    return {
        "id": invitation.id,
        "email": email,
        "role": payload.role,
        "expires_at": invitation.expires_at,
        "token": token,
    }


@router.get("")
def list_pending_invitations(
    membership: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> list[dict]:
    now = utcnow()
    rows = (
        db.query(Invitation)
        .filter(Invitation.org_id == membership.org_id, Invitation.accepted_at.is_(None), Invitation.revoked_at.is_(None))
        .order_by(Invitation.created_at.desc())
        .all()
    )
    return [
        {"id": row.id, "email": row.email, "role": row.role, "expires_at": row.expires_at}
        for row in rows
        if _is_pending(row, now)
    ]


@router.delete("/{invitation_id}", status_code=204)
def revoke_invitation(
    invitation_id: str,
    membership: Membership = Depends(require(MEMBERS_MANAGE)),
    db: Session = Depends(get_db),
) -> Response:
    invitation = (
        db.query(Invitation)
        .filter(Invitation.id == invitation_id, Invitation.org_id == membership.org_id)
        .first()
    )
    if invitation is None or not _is_pending(invitation, utcnow()):
        raise HTTPException(status_code=404, detail="Pending invitation not found")
    invitation.revoked_at = utcnow()
    audit.record(db, membership.org_id, membership.user_id, "invitation.revoked", "invitation", invitation.id)
    db.commit()
    return Response(status_code=204)


@router.post("/accept")
def accept_invitation(
    payload: AcceptInvitationIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    now = utcnow()
    invitation = db.query(Invitation).filter(Invitation.token_hash == hash_token(payload.token)).first()
    if invitation is None or not _is_pending(invitation, now):
        raise HTTPException(status_code=404, detail="Invitation is invalid or has expired")
    if user.email.lower() != invitation.email:
        raise HTTPException(status_code=403, detail="This invitation was sent to a different email address")
    already = (
        db.query(Membership)
        .filter(Membership.user_id == user.id, Membership.org_id == invitation.org_id)
        .first()
    )
    if already is not None:
        raise HTTPException(status_code=409, detail="You are already a member of this organization")

    db.add(Membership(user_id=user.id, org_id=invitation.org_id, role=invitation.role))
    invitation.accepted_at = now
    audit.record(
        db, invitation.org_id, user.id, "invitation.accepted", "invitation", invitation.id,
        {"role": invitation.role},
    )
    db.commit()
    return {"organization_id": invitation.org_id, "role": invitation.role}
