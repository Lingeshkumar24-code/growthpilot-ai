from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db import get_db
from app.models import Membership, User

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized
    user_id = decode_access_token(credentials.credentials)
    if not user_id:
        raise unauthorized
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user


def get_membership(
    x_organization_id: str = Header(..., min_length=1),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Membership:
    """Resolve the organization from the header and verify the user belongs to it.

    Returns 404 for organizations the user cannot access, so existence is not leaked.
    """
    membership = (
        db.query(Membership)
        .filter(Membership.user_id == user.id, Membership.org_id == x_organization_id)
        .first()
    )
    if membership is None:
        raise HTTPException(status_code=404, detail="Organization not found")
    return membership
