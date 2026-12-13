import datetime as dt
import json

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.rbac import CONTENT_READ, CONTENT_WRITE, require
from app.db import get_db
from app.models import ContentItem, ContentVersion, Membership, Organization, SocialPost, utcnow
from app.schemas import ContentIn, ContentUpdate, SchedulePostIn, SocialPostIn
from app.services import audit
from app.services.approval import ensure_independent_approver
from app.services import llm
from app.services.templates import CONTENT_TYPES, PLATFORMS
from app.services.timeutil import as_utc

router = APIRouter(prefix="/api/v1/content", tags=["content"])
social_router = APIRouter(prefix="/api/v1/social", tags=["social"])


def _business_name(db: Session, org_id: str) -> str:
    org = db.get(Organization, org_id)
    return org.name if org else "Your business"


def _add_version(db: Session, item: ContentItem, body: str, source: str) -> None:
    latest = db.query(ContentVersion).filter(ContentVersion.item_id == item.id).count()
    db.add(ContentVersion(item_id=item.id, version=latest + 1, body=body, source=source))
    item.body = body


def _generate(db: Session, item: ContentItem, org_id: str) -> llm.Generation:
    generation = llm.generate_content(
        item.content_type, item.title, item.audience, item.tone, item.keywords,
        item.objective, item.cta, _business_name(db, org_id),
    )
    _add_version(db, item, generation.text, generation.source)
    return generation


def _serialize_item(item: ContentItem) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "content_type": item.content_type,
        "audience": item.audience,
        "tone": item.tone,
        "keywords": item.keywords,
        "objective": item.objective,
        "cta": item.cta,
        "body": item.body,
        "status": item.status,
        "approved_by": item.approved_by,
        "updated_at": item.updated_at,
    }


def _get_item(db: Session, org_id: str, item_id: str) -> ContentItem:
    item = db.query(ContentItem).filter(ContentItem.id == item_id, ContentItem.org_id == org_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Content not found")
    return item


@router.get("/ai-status")
def ai_status(membership: Membership = Depends(require(CONTENT_READ))) -> dict:
    return llm.provider_status()


@router.get("/types")
def content_types(membership: Membership = Depends(require(CONTENT_READ))) -> dict:
    return {"types": list(CONTENT_TYPES)}


class ViralKitIn(BaseModel):
    topic: str = Field(min_length=2, max_length=200)
    platform: str = Field("instagram", pattern="^(instagram|linkedin|x|youtube|facebook)$")
    audience: str | None = Field(None, max_length=200)
    tone: str | None = Field(None, max_length=80)
    keywords: str | None = Field(None, max_length=300)


@router.post("/viral-kit")
def viral_kit(
    payload: ViralKitIn,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    """Generate scroll-stopping hooks, viral caption, hashtags, and @mentions."""
    return llm.generate_viral_kit(
        payload.topic,
        payload.platform,
        payload.audience,
        payload.tone,
        payload.keywords,
        _business_name(db, membership.org_id),
    )


@router.post("", status_code=201)
def create_content(
    payload: ContentIn,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    if payload.content_type not in CONTENT_TYPES:
        raise HTTPException(status_code=422, detail="Unknown content type")
    item = ContentItem(
        org_id=membership.org_id, title=payload.title, content_type=payload.content_type,
        audience=payload.audience, tone=payload.tone, keywords=payload.keywords,
        objective=payload.objective, cta=payload.cta, created_by=membership.user_id,
    )
    db.add(item)
    db.flush()
    if payload.body:
        _add_version(db, item, payload.body, "manual")
        source = "manual"
    else:
        generation = _generate(db, item, membership.org_id)
        source = generation.source
    audit.record(db, membership.org_id, membership.user_id, "content.created", "content", item.id, {"source": source})
    db.commit()
    db.refresh(item)
    return {**_serialize_item(item), "generation": generation.describe() if not payload.body else {"source": "manual", "model": None, "fallback_reason": None}}


@router.post("/{item_id}/regenerate")
def regenerate(
    item_id: str,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    item = _get_item(db, membership.org_id, item_id)
    generation = _generate(db, item, membership.org_id)
    item.status = "draft"
    item.approved_by = None
    audit.record(db, membership.org_id, membership.user_id, "content.regenerated", "content", item.id, {"source": generation.source})
    db.commit()
    db.refresh(item)
    return {**_serialize_item(item), "generation": generation.describe()}


@router.get("")
def list_content(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    membership: Membership = Depends(require(CONTENT_READ)),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(ContentItem).filter(ContentItem.org_id == membership.org_id)
    total = query.count()
    rows = query.order_by(ContentItem.updated_at.desc(), ContentItem.id).offset(offset).limit(limit).all()
    return {"items": [_serialize_item(row) for row in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/{item_id}")
def get_content(
    item_id: str,
    membership: Membership = Depends(require(CONTENT_READ)),
    db: Session = Depends(get_db),
) -> dict:
    item = _get_item(db, membership.org_id, item_id)
    versions = (
        db.query(ContentVersion).filter(ContentVersion.item_id == item.id).order_by(ContentVersion.version.desc()).all()
    )
    return {
        **_serialize_item(item),
        "versions": [
            {"version": v.version, "source": v.source, "body": v.body, "created_at": v.created_at} for v in versions
        ],
    }


@router.patch("/{item_id}")
def update_content(
    item_id: str,
    payload: ContentUpdate,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    item = _get_item(db, membership.org_id, item_id)
    changes = payload.model_dump(exclude_unset=True)
    if "title" in changes:
        if changes["title"] is None:
            raise HTTPException(status_code=422, detail="title cannot be null")
        item.title = changes["title"]
    if "body" in changes and changes["body"] is not None and changes["body"] != item.body:
        _add_version(db, item, changes["body"], "manual")
        item.status = "draft"
        item.approved_by = None
    audit.record(db, membership.org_id, membership.user_id, "content.updated", "content", item.id, {"fields": sorted(changes)})
    db.commit()
    db.refresh(item)
    return _serialize_item(item)


@router.post("/{item_id}/approve")
def approve_content(
    item_id: str,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    item = _get_item(db, membership.org_id, item_id)
    latest = (
        db.query(ContentVersion)
        .filter(ContentVersion.item_id == item.id)
        .order_by(ContentVersion.version.desc())
        .first()
    )
    if latest is None or latest.body != item.body:
        raise HTTPException(status_code=409, detail="Content has no saved version to approve")
    ensure_independent_approver(item.created_by, membership.user_id)
    item.status = "approved"
    item.approved_by = membership.user_id
    audit.record(db, membership.org_id, membership.user_id, "content.approved", "content", item.id)
    db.commit()
    db.refresh(item)
    return _serialize_item(item)


# ---- Social planner: a calendar of drafts. GrowthPilot never publishes to a platform. ----

def _serialize_post(post: SocialPost) -> dict:
    return {
        "id": post.id,
        "platform": post.platform,
        "body": post.body,
        "status": post.status,
        "scheduled_for": as_utc(post.scheduled_for),
        "campaign_id": post.campaign_id,
        "marked_published_at": as_utc(post.marked_published_at),
    }


def _get_post(db: Session, org_id: str, post_id: str) -> SocialPost:
    post = db.query(SocialPost).filter(SocialPost.id == post_id, SocialPost.org_id == org_id).first()
    if post is None:
        raise HTTPException(status_code=404, detail="Post not found")
    return post


@social_router.get("/platforms")
def platforms(membership: Membership = Depends(require(CONTENT_READ))) -> dict:
    return {"platforms": list(PLATFORMS), "publishing": "manual only: GrowthPilot does not post to platforms"}


@social_router.post("/posts", status_code=201)
def create_post(
    payload: SocialPostIn,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    if payload.platform not in PLATFORMS:
        raise HTTPException(status_code=422, detail="Unknown platform")
    post = SocialPost(
        org_id=membership.org_id, platform=payload.platform, body=payload.body,
        scheduled_for=as_utc(payload.scheduled_for), campaign_id=payload.campaign_id,
        created_by=membership.user_id,
    )
    db.add(post)
    db.flush()
    audit.record(db, membership.org_id, membership.user_id, "social.created", "social_post", post.id)
    db.commit()
    db.refresh(post)
    return _serialize_post(post)


@social_router.get("/calendar")
def calendar(
    start: dt.date | None = None,
    end: dt.date | None = None,
    membership: Membership = Depends(require(CONTENT_READ)),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(SocialPost).filter(SocialPost.org_id == membership.org_id)
    if start:
        query = query.filter(SocialPost.scheduled_for >= dt.datetime.combine(start, dt.time.min))
    if end:
        query = query.filter(SocialPost.scheduled_for < dt.datetime.combine(end + dt.timedelta(days=1), dt.time.min))
    posts = query.order_by(SocialPost.scheduled_for.asc().nulls_last(), SocialPost.created_at).all()
    return {"items": [_serialize_post(post) for post in posts]}


@social_router.get("/calendar/export")
def export_calendar(
    membership: Membership = Depends(require(CONTENT_READ)),
    db: Session = Depends(get_db),
) -> Response:
    import csv
    import io

    posts = (
        db.query(SocialPost)
        .filter(SocialPost.org_id == membership.org_id)
        .order_by(SocialPost.scheduled_for.asc().nulls_last(), SocialPost.created_at)
        .all()
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["scheduled_for", "platform", "status", "body"])
    for post in posts:
        safe_body = "'" + post.body if post.body.startswith(("=", "+", "-", "@")) else post.body
        writer.writerow([as_utc(post.scheduled_for).isoformat() if post.scheduled_for else "", post.platform, post.status, safe_body])
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="content-calendar.csv"'},
    )


@social_router.post("/posts/{post_id}/approve")
def approve_post(
    post_id: str,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    post = _get_post(db, membership.org_id, post_id)
    if post.status != "draft":
        raise HTTPException(status_code=409, detail=f"Only drafts can be approved (this one is {post.status})")
    ensure_independent_approver(post.created_by, membership.user_id)
    post.status = "approved"
    post.approved_by = membership.user_id
    audit.record(db, membership.org_id, membership.user_id, "social.approved", "social_post", post.id)
    db.commit()
    return _serialize_post(post)


@social_router.post("/posts/{post_id}/schedule")
def schedule_post(
    post_id: str,
    payload: SchedulePostIn,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    post = _get_post(db, membership.org_id, post_id)
    if post.status not in ("approved", "scheduled"):
        raise HTTPException(status_code=409, detail="Approve the post before scheduling it")
    post.status = "scheduled"
    post.scheduled_for = as_utc(payload.scheduled_for)
    audit.record(db, membership.org_id, membership.user_id, "social.scheduled", "social_post", post.id)
    db.commit()
    return _serialize_post(post)


@social_router.post("/posts/{post_id}/mark-published")
def mark_published(
    post_id: str,
    membership: Membership = Depends(require(CONTENT_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    """Record that a person published this post on the platform themselves."""
    post = _get_post(db, membership.org_id, post_id)
    if post.status != "scheduled":
        raise HTTPException(status_code=409, detail="Only scheduled posts can be marked published")
    post.status = "published_manually"
    post.marked_published_at = utcnow()
    audit.record(db, membership.org_id, membership.user_id, "social.marked_published", "social_post", post.id)
    db.commit()
    return _serialize_post(post)
