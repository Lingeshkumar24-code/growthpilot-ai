"""Knowledge base and RAG search endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.rbac import LEADS_READ, LEADS_WRITE, require
from app.db import get_db
from app.models import KnowledgeDocument, Membership
from app.services import audit, scraper
from app.services.rag import index_document, search_knowledge

router = APIRouter(prefix="/api/v1/knowledge", tags=["knowledge"])


class KnowledgeIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    source_type: str = Field("note", pattern="^(note|faq|product|case_study|research)$")
    content: str = Field(min_length=1, max_length=12000)


class SearchIn(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    top_k: int = Field(3, ge=1, le=10)


class ScrapeIn(BaseModel):
    url: str = Field(min_length=8, max_length=1000)
    save_to_rag: bool = True
    source_type: str = Field("research", pattern="^(note|faq|product|case_study|research)$")


def _serialize(doc: KnowledgeDocument) -> dict:
    return {
        "id": doc.id,
        "title": doc.title,
        "source_type": doc.source_type,
        "content": doc.content,
        "created_at": doc.created_at,
    }


@router.get("")
def list_documents(
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    rows = (
        db.query(KnowledgeDocument)
        .filter(KnowledgeDocument.org_id == membership.org_id)
        .order_by(KnowledgeDocument.created_at.desc())
        .all()
    )
    return {"items": [_serialize(r) for r in rows]}


@router.post("", status_code=201)
def add_document(
    payload: KnowledgeIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    doc = index_document(db, membership.org_id, membership.user_id, payload.title, payload.source_type, payload.content)
    audit.record(db, membership.org_id, membership.user_id, "knowledge.created", "knowledge_document", doc.id)
    db.commit()
    return _serialize(doc)


@router.post("/search")
def search_documents(
    payload: SearchIn,
    membership: Membership = Depends(require(LEADS_READ)),
    db: Session = Depends(get_db),
) -> dict:
    return {"items": search_knowledge(db, membership.org_id, payload.query, payload.top_k)}


@router.post("/scrape", status_code=201)
def scrape_and_index(
    payload: ScrapeIn,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> dict:
    """Scrape a public web page via Bright Data (if configured) or direct HTTP and index it into RAG."""
    try:
        scraped = scraper.scrape_url(payload.url)
    except scraper.ScrapeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    doc_id = None
    if payload.save_to_rag:
        doc = index_document(
            db,
            membership.org_id,
            membership.user_id,
            scraped["title"],
            payload.source_type,
            f"Source URL: {scraped['url']}\n\n{scraped['content']}",
        )
        doc_id = doc.id
        audit.record(db, membership.org_id, membership.user_id, "knowledge.scraped", "knowledge_document", doc.id, {"provider": scraped["provider"]})
        db.commit()
    return {
        "url": scraped["url"],
        "title": scraped["title"],
        "provider": scraped["provider"],
        "document_id": doc_id,
        "preview": scraped["content"][:400],
    }


@router.delete("/{doc_id}", status_code=204)
def delete_document(
    doc_id: str,
    membership: Membership = Depends(require(LEADS_WRITE)),
    db: Session = Depends(get_db),
) -> Response:
    doc = (
        db.query(KnowledgeDocument)
        .filter(KnowledgeDocument.id == doc_id, KnowledgeDocument.org_id == membership.org_id)
        .first()
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="Knowledge document not found")
    db.delete(doc)
    audit.record(db, membership.org_id, membership.user_id, "knowledge.deleted", "knowledge_document", doc_id)
    db.commit()
    return Response(status_code=204)
