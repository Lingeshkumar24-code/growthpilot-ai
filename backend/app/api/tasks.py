import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.core.rbac import LEADS_READ, LEADS_WRITE, require
from app.db import get_db
from app.models import Lead, Membership, Task, utcnow
from app.schemas import TaskIn, TaskUpdate
from app.services import audit
from app.services.timeutil import as_utc

router = APIRouter(prefix="/api/v1/tasks", tags=["tasks"])


def _serialize(task: Task, now: dt.datetime) -> dict:
    due = as_utc(task.due_at)
    if task.completed_at is not None:
        status = "completed"
    elif due is not None and due < now:
        status = "overdue"
    else:
        status = "open"
    return {
        "id": task.id,
        "title": task.title,
        "due_at": due,
        "lead_id": task.lead_id,
        "assignee_id": task.assignee_id,
        "completed_at": as_utc(task.completed_at),
        "status": status,
    }


def _get_task(db: Session, org_id: str, task_id: str) -> Task:
    task = db.query(Task).filter(Task.id == task_id, Task.org_id == org_id).first()
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


def _validate_references(db: Session, org_id: str, assignee_id: str | None, lead_id: str | None) -> None:
    if assignee_id:
        member = (
            db.query(Membership)
            .filter(Membership.org_id == org_id, Membership.user_id == assignee_id)
            .first()
        )
        if member is None:
            raise HTTPException(status_code=422, detail="Assignee is not a member of this organization")
    if lead_id:
        lead = db.query(Lead).filter(Lead.id == lead_id, Lead.org_id == org_id).first()
        if lead is None:
            raise HTTPException(status_code=422, detail="Lead not found in this organization")


@router.post("", status_code=201)
def create_task(
    payload: TaskIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    _validate_references(db, membership.org_id, payload.assignee_id, payload.lead_id)
    task = Task(
        org_id=membership.org_id,
        title=payload.title,
        due_at=as_utc(payload.due_at),
        assignee_id=payload.assignee_id,
        lead_id=payload.lead_id,
        created_by=membership.user_id,
    )
    db.add(task)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "task.created", "task", task.id)
    db.commit()
    db.refresh(task)
    return _serialize(task, utcnow())


@router.get("")
def list_tasks(
    status: str | None = Query(None, pattern="^(open|completed|overdue)$"),
    mine: bool = False,
    lead_id: str | None = Query(None, max_length=36),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """status=open returns every task not yet completed, including overdue ones."""
    now = utcnow()
    query = db.query(Task).filter(Task.org_id == membership.org_id)
    if mine:
        query = query.filter(Task.assignee_id == membership.user_id)
    if lead_id:
        query = query.filter(Task.lead_id == lead_id)
    rows = query.order_by(Task.due_at.asc().nulls_last(), Task.created_at, Task.id).all()

    items = [_serialize(task, now) for task in rows]
    if status == "open":
        items = [item for item in items if item["status"] != "completed"]
    elif status:
        items = [item for item in items if item["status"] == status]
    return {"items": items[offset : offset + limit], "total": len(items), "limit": limit, "offset": offset}


@router.get("/reminders")
def get_reminders(
    window_hours: int = Query(24, ge=1, le=168),
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Open tasks assigned to the current user that are overdue or due within the window."""
    now = utcnow()
    horizon = now + dt.timedelta(hours=window_hours)
    rows = (
        db.query(Task)
        .filter(
            Task.org_id == membership.org_id,
            Task.assignee_id == membership.user_id,
            Task.completed_at.is_(None),
            Task.due_at.isnot(None),
        )
        .all()
    )
    overdue, due_soon = [], []
    for task in rows:
        item = _serialize(task, now)
        if item["due_at"] < now:
            overdue.append(item)
        elif item["due_at"] <= horizon:
            due_soon.append(item)
    overdue.sort(key=lambda item: item["due_at"])
    due_soon.sort(key=lambda item: item["due_at"])
    return {"overdue": overdue, "due_soon": due_soon, "window_hours": window_hours}


@router.patch("/{task_id}")
def update_task(
    task_id: str,
    payload: TaskUpdate,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    task = _get_task(db, membership.org_id, task_id)
    changes = payload.model_dump(exclude_unset=True)
    if "title" in changes and changes["title"] is None:
        raise HTTPException(status_code=422, detail="title cannot be null")
    _validate_references(db, membership.org_id, changes.get("assignee_id"), changes.get("lead_id"))

    completed = changes.pop("completed", None)
    if "due_at" in changes:
        changes["due_at"] = as_utc(changes["due_at"])
    for field, value in changes.items():
        setattr(task, field, value)
    if completed is True and task.completed_at is None:
        task.completed_at = utcnow()
    elif completed is False:
        task.completed_at = None

    fields = sorted(list(changes) + (["completed"] if completed is not None else []))
    audit.record(db, membership.org_id, membership.user_id, "task.updated", "task", task.id, {"fields": fields})
    db.commit()
    db.refresh(task)
    return _serialize(task, utcnow())


@router.delete("/{task_id}", status_code=204)
def delete_task(
    task_id: str,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> Response:
    task = _get_task(db, membership.org_id, task_id)
    audit.record(db, membership.org_id, membership.user_id, "task.deleted", "task", task.id)
    db.delete(task)
    db.commit()
    return Response(status_code=204)
