import datetime as dt
from collections import Counter

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.rbac import ANALYTICS_READ, require
from app.db import get_db
from app.models import Campaign, ContentItem, FollowUp, KnowledgeDocument, Lead, Membership, Organization, SocialPost, Task
from app.services import llm
from app.services.lead_scoring import classify
from app.schemas import LeadStage
from typing import get_args

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])
STAGES = list(get_args(LeadStage))


def _percent(part: int, whole: int) -> float | None:
    """Percentage, or None when there is nothing to divide by."""
    if whole <= 0:
        return None
    return round(part * 100 / whole, 1)


@router.get("/summary")
def summary(
    start: dt.date | None = Query(None, alias="from"),
    end: dt.date | None = Query(None, alias="to"),
    membership: Membership = Depends(require(ANALYTICS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Metrics computed from stored records. Leads are filtered by creation date when a range is given.

    Conversion rate = won / (won + lost) for leads in the range. Null when neither exists.
    Stage counts reflect each lead's current stage, not the path it took.
    """
    org_id = membership.org_id
    lead_query = db.query(Lead).filter(Lead.org_id == org_id)
    if start:
        lead_query = lead_query.filter(Lead.created_at >= dt.datetime.combine(start, dt.time.min))
    if end:
        lead_query = lead_query.filter(Lead.created_at < dt.datetime.combine(end + dt.timedelta(days=1), dt.time.min))
    leads = lead_query.all()

    stage_counts = Counter(lead.stage for lead in leads)
    won, lost = stage_counts.get("won", 0), stage_counts.get("lost", 0)
    classes = Counter(classify(lead.score) if lead.score is not None else "unscored" for lead in leads)
    sources = Counter(lead.source or "unknown" for lead in leads)

    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    open_tasks = db.query(Task).filter(Task.org_id == org_id, Task.completed_at.is_(None)).all()
    overdue = sum(1 for task in open_tasks if task.due_at is not None and task.due_at.replace(tzinfo=None) < now)

    followups = db.query(FollowUp).filter(FollowUp.org_id == org_id).all()
    followup_counts = Counter(item.status for item in followups)

    campaigns = db.query(Campaign).filter(Campaign.org_id == org_id).all()
    content_items = db.query(ContentItem).filter(ContentItem.org_id == org_id).all()

    return {
        "range": {"from": start.isoformat() if start else None, "to": end.isoformat() if end else None},
        "leads": {
            "total": len(leads),
            "by_stage": {stage: stage_counts.get(stage, 0) for stage in STAGES},
            "by_classification": dict(classes),
            "conversion_rate_percent": _percent(won, won + lost),
            "sources": [{"source": name, "count": count} for name, count in sources.most_common()],
        },
        "tasks": {"open": len(open_tasks), "overdue": overdue},
        "outreach": {
            "drafts_awaiting_approval": followup_counts.get("draft", 0),
            "approved_not_sent": followup_counts.get("approved", 0),
            "recorded_by_mock_transport": followup_counts.get("sent_mock", 0),
            "note": "Mock transport only. No email is delivered by this system.",
        },
        "content": {
            "items": len(content_items),
            "approved": sum(1 for item in content_items if item.status == "approved"),
        },
        "campaigns": {
            "plans": len(campaigns),
            "approved": sum(1 for c in campaigns if c.status == "approved"),
            "planned_budget_cents": sum(c.budget_cents for c in campaigns),
            "note": "Planned budgets only. Nothing is spent by this system.",
        },
    }


@router.get("/report")
def detailed_report(
    start: dt.date | None = Query(None, alias="from"),
    end: dt.date | None = Query(None, alias="to"),
    membership: Membership = Depends(require(ANALYTICS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Generate a comprehensive, export-ready business growth & marketing report."""
    org_id = membership.org_id
    org = db.get(Organization, org_id)
    org_name = org.name if org else "Organization"

    lead_query = db.query(Lead).filter(Lead.org_id == org_id)
    if start:
        lead_query = lead_query.filter(Lead.created_at >= dt.datetime.combine(start, dt.time.min))
    if end:
        lead_query = lead_query.filter(Lead.created_at < dt.datetime.combine(end + dt.timedelta(days=1), dt.time.min))
    leads = lead_query.all()

    total_leads = len(leads)
    scored_values = [lead.score for lead in leads if lead.score is not None]
    avg_score = round(sum(scored_values) / len(scored_values), 1) if scored_values else None

    stage_counts = Counter(lead.stage for lead in leads)
    won, lost = stage_counts.get("won", 0), stage_counts.get("lost", 0)
    conv_rate = _percent(won, won + lost)
    classes = Counter(classify(lead.score) if lead.score is not None else "unscored" for lead in leads)

    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    open_tasks = db.query(Task).filter(Task.org_id == org_id, Task.completed_at.is_(None)).all()
    overdue = sum(1 for t in open_tasks if t.due_at is not None and t.due_at.replace(tzinfo=None) < now)

    followups = db.query(FollowUp).filter(FollowUp.org_id == org_id).all()
    fu_counts = Counter(f.status for f in followups)

    content_items = db.query(ContentItem).filter(ContentItem.org_id == org_id).all()
    social_posts = db.query(SocialPost).filter(SocialPost.org_id == org_id).all()
    social_platforms = Counter(p.platform for p in social_posts)
    campaigns = db.query(Campaign).filter(Campaign.org_id == org_id).all()
    knowledge_count = db.query(KnowledgeDocument).filter(KnowledgeDocument.org_id == org_id).count()

    kpis = {
        "total_leads": total_leads,
        "scored_leads": len(scored_values),
        "average_score": avg_score,
        "conversion_rate_percent": conv_rate,
        "open_tasks": len(open_tasks),
        "overdue_tasks": overdue,
        "followups_draft": fu_counts.get("draft", 0),
        "followups_approved": fu_counts.get("approved", 0),
        "followups_sent": fu_counts.get("sent", 0) + fu_counts.get("sent_mock", 0),
        "content_items": len(content_items),
        "content_approved": sum(1 for c in content_items if c.status == "approved"),
        "social_posts": len(social_posts),
        "campaign_plans": len(campaigns),
        "planned_budget_cents": sum(c.budget_cents for c in campaigns),
        "knowledge_documents": knowledge_count,
    }

    recommendations: list[str] = []
    if overdue:
        recommendations.append(f"Resolve {overdue} overdue follow-up task(s) to prevent pipeline stall.")
    if fu_counts.get("draft", 0):
        recommendations.append(f"Review and approve {fu_counts['draft']} pending follow-up draft(s).")
    if classes.get("unscored", 0):
        recommendations.append(f"Score {classes['unscored']} unscored lead(s) so sales can prioritize outreach.")
    if knowledge_count == 0:
        recommendations.append("Scrape competitor or product URLs into the Knowledge Base (RAG) for richer Research Agent briefs.")
    if not recommendations:
        recommendations.append("Pipeline and marketing cadence are healthy. Continue qualifying hot leads and publishing scheduled content.")

    summary_gen = llm.generate_report_summary(org_name, kpis, recommendations)
    top_leads = [
        {
            "name": lead.name,
            "company": lead.company or "—",
            "stage": lead.stage,
            "score": lead.score,
            "classification": lead.classification or "unscored",
        }
        for lead in sorted(leads, key=lambda l: (l.score is not None, l.score or -1), reverse=True)[:5]
    ]
    pipeline_funnel = [
        {"stage": stage, "count": stage_counts.get(stage, 0), "share_percent": _percent(stage_counts.get(stage, 0), total_leads) or 0.0}
        for stage in STAGES
    ]
    campaign_rows = [
        {"name": c.name, "status": c.status, "budget_cents": c.budget_cents, "duration_days": c.duration_days}
        for c in campaigns
    ]

    generated_at = dt.datetime.now(dt.timezone.utc).isoformat()
    md_lines = [
        f"# {org_name} — Business Growth & Marketing Report",
        f"Generated: {generated_at}",
        "",
        "## Executive Summary",
        summary_gen.text,
        "",
        "## Key Metrics",
        f"- Total Leads: {total_leads} (Scored: {len(scored_values)}, Avg Score: {avg_score if avg_score is not None else 'N/A'})",
        f"- Conversion Rate: {f'{conv_rate}%' if conv_rate is not None else 'N/A'}",
        f"- Open Tasks: {len(open_tasks)} (Overdue: {overdue})",
        f"- Outreach: {kpis['followups_draft']} drafts, {kpis['followups_approved']} approved, {kpis['followups_sent']} sent",
        f"- Content & Social: {len(content_items)} content items, {len(social_posts)} social posts",
        f"- Campaigns: {len(campaigns)} plans (${sum(c.budget_cents for c in campaigns) / 100:,.2f} planned budget)",
        f"- Knowledge Base (RAG): {knowledge_count} indexed documents",
        "",
        "## Pipeline Funnel",
        *[f"- {row['stage']}: {row['count']} ({row['share_percent']}%)" for row in pipeline_funnel],
        "",
        "## Recommendations",
        *[f"- {rec}" for rec in recommendations],
    ]

    return {
        "generated_at": generated_at,
        "organization": org_name,
        "range": {"from": start.isoformat() if start else None, "to": end.isoformat() if end else None},
        "executive_summary": summary_gen.text,
        "summary_source": summary_gen.source,
        "summary_model": summary_gen.model,
        "kpis": kpis,
        "pipeline_funnel": pipeline_funnel,
        "scoring_breakdown": {
            "hot": classes.get("hot", 0),
            "warm": classes.get("warm", 0),
            "cold": classes.get("cold", 0),
            "unscored": classes.get("unscored", 0),
        },
        "top_leads": top_leads,
        "campaigns": campaign_rows,
        "social_by_platform": dict(social_platforms),
        "recommendations": recommendations,
        "markdown": "\n".join(md_lines),
    }
