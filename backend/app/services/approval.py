from fastapi import HTTPException


def ensure_independent_approver(author_id: str | None, approver_id: str) -> None:
    """Human approval means a second person signs off. Authors cannot approve their own work."""
    if author_id is not None and author_id == approver_id:
        raise HTTPException(status_code=403, detail="Approval must come from a different team member than the author")
