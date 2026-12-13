from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.rbac import LEADS_EXPORT, LEADS_IMPORT, LEADS_READ, LEADS_WRITE, require
from app.db import get_db
from app.models import Lead, LeadActivity, Membership, Task, utcnow
from app.schemas import ActivityIn, ActivityList, ActivityOut, LeadIn, LeadList, LeadOut, LeadUpdate
from app.services import audit
from app.services.activity import log_activity
from app.services.csv_io import MAX_IMPORT_BYTES, CsvError, export_leads_csv, parse_leads_csv
from app.services.lead_scoring import DEFAULT_WEIGHTS, score_lead

router = APIRouter(prefix="/api/v1/leads", tags=["leads"])
FACTORS = list(DEFAULT_WEIGHTS)


def _apply_score(lead: Lead) -> None:
    factors = {name: getattr(lead, name) for name in FACTORS}
    if all(value is None for value in factors.values()):
        lead.score = None
        lead.classification = None
        return
    result = score_lead(factors)
    lead.score = result["score"]
    lead.classification = result["classification"]


def _ensure_unique_email(db: Session, org_id: str, email: str | None, exclude_id: str | None = None) -> None:
    if not email:
        return
    query = db.query(Lead).filter(Lead.org_id == org_id, Lead.email == email)
    if exclude_id is not None:
        query = query.filter(Lead.id != exclude_id)
    if query.first() is not None:
        raise HTTPException(status_code=409, detail="A lead with this email already exists")


def _get_lead(db: Session, org_id: str, lead_id: str) -> Lead:
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.org_id == org_id).first()
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead


@router.post("", response_model=LeadOut, status_code=201)
def create_lead(
    payload: LeadIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> Lead:
    data = payload.model_dump()
    if data.get("email"):
        data["email"] = data["email"].lower()
    _ensure_unique_email(db, membership.org_id, data.get("email"))
    lead = Lead(org_id=membership.org_id, **data)
    _apply_score(lead)
    db.add(lead)
    db.flush()
    log_activity(db, lead, membership.user_id, "created", to_stage=lead.stage)
    audit.record(db, membership.org_id, membership.user_id, "lead.created", "lead", lead.id)
    db.commit()
    db.refresh(lead)
    return lead


@router.post("/import")
def import_leads(
    file: UploadFile = File(...),
    membership: Membership = Depends(require(LEADS_IMPORT)),
    db: Session = Depends(get_db),
) -> dict:
    raw = file.file.read(MAX_IMPORT_BYTES + 1)
    if len(raw) > MAX_IMPORT_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 1 MB import limit")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=422, detail="File must be UTF-8 encoded")
    try:
        rows, issues = parse_leads_csv(text)
    except CsvError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    existing = {
        email
        for (email,) in db.query(Lead.email)
        .filter(Lead.org_id == membership.org_id, Lead.email.isnot(None))
        .all()
    }
    imported = 0
    for row_number, data in rows:
        email = data.get("email")
        if email:
            email = email.lower()
            data["email"] = email
            if email in existing:
                issues.append({"row": row_number, "reason": "duplicate email"})
                continue
            existing.add(email)
        lead = Lead(org_id=membership.org_id, **data)
        _apply_score(lead)
        db.add(lead)
        db.flush()
        log_activity(db, lead, membership.user_id, "created", to_stage=lead.stage)
        imported += 1

    issues.sort(key=lambda issue: issue["row"])
    audit.record(
        db, membership.org_id, membership.user_id, "lead.imported", "lead", None,
        {"imported": imported, "skipped": len(issues)},
    )
    db.commit()
    return {"imported": imported, "skipped": len(issues), "issues": issues}


@router.get("/export")
def export_leads(
    membership: Membership = Depends(require(LEADS_EXPORT)),
    db: Session = Depends(get_db),
) -> Response:
    leads = (
        db.query(Lead)
        .filter(Lead.org_id == membership.org_id)
        .order_by(Lead.created_at, Lead.id)
        .all()
    )
    audit.record(db, membership.org_id, membership.user_id, "lead.exported", "lead", None, {"count": len(leads)})
    db.commit()
    return Response(
        content=export_leads_csv(leads),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="leads.csv"'},
    )


@router.get("", response_model=LeadList)
def list_leads(
    stage: str | None = None,
    classification: str | None = None,
    q: str | None = Query(None, max_length=200),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(Lead).filter(Lead.org_id == membership.org_id)
    if stage:
        query = query.filter(Lead.stage == stage)
    if classification:
        query = query.filter(Lead.classification == classification)
    if q:
        pattern = f"%{q}%"
        query = query.filter(or_(Lead.name.ilike(pattern), Lead.company.ilike(pattern), Lead.email.ilike(pattern)))
    total = query.count()
    items = query.order_by(Lead.created_at.desc(), Lead.id).offset(offset).limit(limit).all()
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.get("/{lead_id}/score")
def explain_score(
    lead_id: str,
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Explain the stored score: each factor's contribution and which factors helped or hurt."""
    lead = _get_lead(db, membership.org_id, lead_id)
    factors = {name: getattr(lead, name) for name in FACTORS}
    if all(value is None for value in factors.values()):
        return {
            "score": None,
            "classification": None,
            "method": "weighted_rules_v1",
            "factors": factors,
            "contributions": {},
            "missing_factors": FACTORS,
            "positive_signals": [],
            "negative_signals": [],
            "calibrated_probability": None,
        }
    result = score_lead(factors)
    return {
        **result,
        "factors": factors,
        # Rule of thumb for explanation only: 60+ helps, below 40 hurts.
        "positive_signals": [name for name, value in factors.items() if value is not None and value >= 60],
        "negative_signals": [name for name, value in factors.items() if value is not None and value < 40],
    }


@router.get("/{lead_id}", response_model=LeadOut)
def get_lead(
    lead_id: str,
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> Lead:
    return _get_lead(db, membership.org_id, lead_id)


@router.patch("/{lead_id}", response_model=LeadOut)
def update_lead(
    lead_id: str,
    payload: LeadUpdate,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> Lead:
    lead = _get_lead(db, membership.org_id, lead_id)
    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is None:
        raise HTTPException(status_code=422, detail="name cannot be null")
    if changes.get("email"):
        changes["email"] = changes["email"].lower()
    if "email" in changes:
        _ensure_unique_email(db, membership.org_id, changes["email"], exclude_id=lead.id)

    previous_stage = lead.stage
    for field, value in changes.items():
        setattr(lead, field, value)
    _apply_score(lead)
    lead.updated_at = utcnow()
    if lead.stage != previous_stage:
        log_activity(
            db, lead, membership.user_id, "stage_changed",
            from_stage=previous_stage, to_stage=lead.stage,
        )
    audit.record(
        db, membership.org_id, membership.user_id, "lead.updated", "lead", lead.id,
        {"fields": sorted(changes.keys())},
    )
    db.commit()
    db.refresh(lead)
    return lead


@router.delete("/{lead_id}", status_code=204)
def delete_lead(
    lead_id: str,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> Response:
    lead = _get_lead(db, membership.org_id, lead_id)
    audit.record(db, membership.org_id, membership.user_id, "lead.deleted", "lead", lead.id)
    db.query(LeadActivity).filter(LeadActivity.lead_id == lead.id).delete()
    db.query(Task).filter(Task.lead_id == lead.id).update({"lead_id": None}, synchronize_session=False)
    db.delete(lead)
    db.commit()
    return Response(status_code=204)


@router.post("/{lead_id}/activities", response_model=ActivityOut, status_code=201)
def add_note(
    lead_id: str,
    payload: ActivityIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> LeadActivity:
    lead = _get_lead(db, membership.org_id, lead_id)
    entry = log_activity(db, lead, membership.user_id, "note", body=payload.body)
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/{lead_id}/activities", response_model=ActivityList)
def list_activities(
    lead_id: str,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    _get_lead(db, membership.org_id, lead_id)
    query = db.query(LeadActivity).filter(
        LeadActivity.org_id == membership.org_id, LeadActivity.lead_id == lead_id
    )
    total = query.count()
    items = query.order_by(LeadActivity.created_at.desc(), LeadActivity.id).offset(offset).limit(limit).all()
    return {"items": items, "total": total, "limit": limit, "offset": offset}
