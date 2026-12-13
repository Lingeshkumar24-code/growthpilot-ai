from fastapi import Depends, HTTPException

from app.deps import get_membership
from app.models import Membership

LEADS_READ = "leads:read"
LEADS_WRITE = "leads:write"
LEADS_IMPORT = "leads:import"
LEADS_EXPORT = "leads:export"
AUDIT_READ = "audit:read"
MEMBERS_READ = "members:read"
MEMBERS_MANAGE = "members:manage"
OUTREACH_READ = "outreach:read"
OUTREACH_WRITE = "outreach:write"
OUTREACH_APPROVE = "outreach:approve"
CONTENT_READ = "content:read"
CONTENT_WRITE = "content:write"
CAMPAIGNS_READ = "campaigns:read"
CAMPAIGNS_WRITE = "campaigns:write"
ANALYTICS_READ = "analytics:read"

_ALL = frozenset({
    LEADS_READ, LEADS_WRITE, LEADS_IMPORT, LEADS_EXPORT, AUDIT_READ, MEMBERS_READ, MEMBERS_MANAGE,
    OUTREACH_READ, OUTREACH_WRITE, OUTREACH_APPROVE, CONTENT_READ, CONTENT_WRITE,
    CAMPAIGNS_READ, CAMPAIGNS_WRITE, ANALYTICS_READ,
})

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "owner": _ALL,
    "admin": _ALL,
    "marketing_manager": frozenset({
        LEADS_READ, LEADS_EXPORT, MEMBERS_READ,
        OUTREACH_READ, OUTREACH_WRITE, OUTREACH_APPROVE,
        CONTENT_READ, CONTENT_WRITE, CAMPAIGNS_READ, CAMPAIGNS_WRITE, ANALYTICS_READ,
    }),
    "sales_rep": frozenset({
        LEADS_READ, LEADS_WRITE, LEADS_IMPORT, MEMBERS_READ,
        OUTREACH_READ, OUTREACH_WRITE, CONTENT_READ, CAMPAIGNS_READ,
    }),
    "analyst": frozenset({
        LEADS_READ, LEADS_EXPORT, MEMBERS_READ,
        OUTREACH_READ, CONTENT_READ, CAMPAIGNS_READ, ANALYTICS_READ,
    }),
}


def require(permission: str):
    """FastAPI dependency: resolves the organization membership and checks the permission."""

    def checker(membership: Membership = Depends(get_membership)) -> Membership:
        if permission not in ROLE_PERMISSIONS.get(membership.role, frozenset()):
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return membership

    return checker
