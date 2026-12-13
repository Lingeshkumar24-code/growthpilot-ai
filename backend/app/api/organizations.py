from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import Membership, Organization, User

router = APIRouter(prefix="/api/v1/organizations", tags=["organizations"])


@router.get("")
def list_organizations(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = (
        db.query(Membership, Organization)
        .join(Organization, Organization.id == Membership.org_id)
        .filter(Membership.user_id == user.id)
        .all()
    )
    return [{"id": org.id, "name": org.name, "role": membership.role} for membership, org in rows]
