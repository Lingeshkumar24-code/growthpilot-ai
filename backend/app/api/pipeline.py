import datetime as dt
import json
from typing import get_args

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.rbac import LEADS_READ, LEADS_WRITE, require
from app.db import get_db
from app.models import Campaign, ContentItem, ContentVersion, FollowUp, Lead, Membership, Organization, SocialPost, Task, utcnow
from app.schemas import LeadStage
from app.services import activity, audit, rag
from app.services.lead_scoring import score_lead
from app.services.templates import campaign_strategy, content_body, followup_draft

router = APIRouter(prefix="/api/v1/pipeline", tags=["pipeline"])
STAGES = list(get_args(LeadStage))
CARD_LIMIT = 50


@router.get("")
def get_pipeline(
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    org_id = membership.org_id
    counts = dict(
        db.query(Lead.stage, func.count(Lead.id))
        .filter(Lead.org_id == org_id)
        .group_by(Lead.stage)
        .all()
    )
    stages = []
    for stage in STAGES:
        cards = (
            db.query(Lead)
            .filter(Lead.org_id == org_id, Lead.stage == stage)
            .order_by(Lead.score.desc().nulls_last(), Lead.updated_at.desc(), Lead.id)
            .limit(CARD_LIMIT)
            .all()
        )
        stages.append(
            {
                "stage": stage,
                "count": counts.get(stage, 0),
                "leads": [
                    {
                        "id": lead.id,
                        "name": lead.name,
                        "company": lead.company,
                        "score": lead.score,
                        "classification": lead.classification,
                        "updated_at": lead.updated_at,
                    }
                    for lead in cards
                ],
            }
        )
    return {"stages": stages, "total": sum(counts.values())}


DEMO_LEADS = [
    {"name": "Aarav Sharma", "email": "aarav@nexuscloud.example", "company": "Nexus Cloud", "stage": "new", "source": "website", "profile_fit": 82, "engagement": 76, "purchase_intent": 70, "budget_suitability": 78, "recent_activity": 80},
    {"name": "Priya Nair", "email": "priya@brightretail.example", "company": "Bright Retail", "stage": "contacted", "source": "linkedin", "profile_fit": 75, "engagement": 68, "purchase_intent": 62, "budget_suitability": 70, "recent_activity": 65},
    {"name": "Vikram Desai", "email": "vikram@finpulse.example", "company": "FinPulse", "stage": "qualified", "source": "referral", "profile_fit": 92, "engagement": 88, "purchase_intent": 90, "budget_suitability": 86, "recent_activity": 94},
    {"name": "Meera Iyer", "email": "meera@veloxai.example", "company": "Velox AI", "stage": "proposal", "source": "webinar", "profile_fit": 88, "engagement": 84, "purchase_intent": 82, "budget_suitability": 80, "recent_activity": 78},
    {"name": "Rohan Kapoor", "email": "rohan@orbitlabs.example", "company": "Orbit Labs", "stage": "negotiation", "source": "outbound", "profile_fit": 85, "engagement": 90, "purchase_intent": 88, "budget_suitability": 84, "recent_activity": 92},
    {"name": "Ananya Verma", "email": "ananya@solaris.example", "company": "Solaris Tech", "stage": "won", "source": "referral", "profile_fit": 95, "engagement": 92, "purchase_intent": 94, "budget_suitability": 90, "recent_activity": 96},
    {"name": "Kabir Mehta", "email": "kabir@craftco.example", "company": "Craft & Co", "stage": "lost", "source": "ads", "profile_fit": 42, "engagement": 35, "purchase_intent": 28, "budget_suitability": 30, "recent_activity": 25},
]


@router.post("/demo", status_code=201)
def load_demo_data(
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    """Populate realistic sample leads, tasks, drafts, and RAG docs so a new workspace can be explored immediately."""
    org_id = membership.org_id
    existing_emails = {
        row[0]
        for row in db.query(Lead.email).filter(Lead.org_id == org_id, Lead.email.isnot(None)).all()
    }
    org = db.get(Organization, org_id)
    biz_name = org.name if org else "GrowthPilot Demo"
    now = utcnow()
    created_leads: list[Lead] = []

    for spec in DEMO_LEADS:
        if spec["email"] in existing_emails:
            continue
        factors = {
            k: spec[k]
            for k in ("profile_fit", "engagement", "purchase_intent", "budget_suitability", "recent_activity")
        }
        scored = score_lead(factors)
        lead = Lead(
            org_id=org_id,
            name=spec["name"],
            email=spec["email"],
            company=spec["company"],
            stage=spec["stage"],
            source=spec["source"],
            score=scored["score"],
            classification=scored["classification"],
            **factors,
        )
        db.add(lead)
        db.flush()
        activity.log_activity(db, lead, membership.user_id, "created", body="Loaded from demo workspace")
        created_leads.append(lead)

    if created_leads:
        db.add(Task(
            org_id=org_id,
            lead_id=created_leads[0].id,
            title=f"Follow up with {created_leads[0].name} on pricing",
            due_at=now + dt.timedelta(hours=6),
        ))
        if len(created_leads) > 2:
            db.add(Task(
                org_id=org_id,
                lead_id=created_leads[2].id,
                title=f"Send proposal deck to {created_leads[2].company}",
                due_at=now - dt.timedelta(hours=4),
            ))
            subj, body = followup_draft(created_leads[2].name, created_leads[2].company, biz_name, "Following up on your demo request")
            db.add(FollowUp(org_id=org_id, lead_id=created_leads[2].id, drafted_by=membership.user_id, subject=subj, body=body, source="template"))

        sample_body = content_body("instagram_caption", "AI Growth Launch", "Founders", "Bold", "AI marketing, automation", "Book more demos", "Comment GROWTH below!", biz_name)
        c_item = ContentItem(org_id=org_id, title="AI Growth Launch Caption", content_type="instagram_caption", body=sample_body, created_by=membership.user_id)
        db.add(c_item)
        db.flush()
        db.add(ContentVersion(item_id=c_item.id, version=1, body=sample_body, source="template"))

        db.add(SocialPost(org_id=org_id, platform="linkedin", body="Launching our automated AI lead scoring workflow this week!", status="scheduled", scheduled_for=now + dt.timedelta(days=1), created_by=membership.user_id))

        channels = [{"name": "Email", "weight": 50, "amount_cents": 250000}, {"name": "LinkedIn", "weight": 30, "amount_cents": 150000}, {"name": "Search", "weight": 20, "amount_cents": 100000}]
        db.add(Campaign(
            org_id=org_id,
            name="Q1 Pipeline Acceleration",
            objective="Generate 50 qualified B2B demos",
            budget_cents=500000,
            duration_days=30,
            channels=json.dumps(channels),
            allocation=json.dumps(channels),
            strategy=json.dumps(campaign_strategy("Q1 Pipeline Acceleration", "GrowthPilot AI", "B2B SaaS Founders", "Generate 50 qualified B2B demos", channels, 30)),
            created_by=membership.user_id,
        ))
        rag.index_document(
            db,
            org_id,
            membership.user_id,
            f"{biz_name} — Ideal Customer Profile",
            "product",
            f"{biz_name} helps growing B2B teams score leads, automate follow-ups, and run AI-assisted campaigns.",
        )
        audit.record(db, org_id, membership.user_id, "pipeline.demo_loaded", "lead", None, {"leads_created": len(created_leads)})

    db.commit()
    return {"leads_created": len(created_leads)}
