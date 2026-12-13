"""Lightweight portable RAG vector indexing and cosine similarity search.

Uses a deterministic hashed character/word n-gram embedding (64 dimensions) stored as JSON
so vector retrieval works identically on SQLite and PostgreSQL + pgvector without external APIs.
"""

from __future__ import annotations

import hashlib
import json
import math
import re

from sqlalchemy.orm import Session

from app.models import KnowledgeDocument

EMBED_DIM = 64
TOKEN_RE = re.compile(r"[a-z0-9]{2,}")


def embed_text(text: str) -> list[float]:
    """Compute a normalized 64-dim vector from word and character-3gram tokens."""
    vec = [0.0] * EMBED_DIM
    lowered = text.lower()
    tokens = TOKEN_RE.findall(lowered)
    if not tokens:
        return vec
    grams: list[str] = list(tokens)
    for tok in tokens:
        for i in range(len(tok) - 2):
            grams.append(tok[i : i + 3])
    for gram in grams:
        digest = hashlib.blake2b(gram.encode("utf-8"), digest_size=4).digest()
        idx = int.from_bytes(digest, "big") % EMBED_DIM
        sign = 1.0 if (digest[0] & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


def index_document(
    db: Session, org_id: str, user_id: str | None, title: str, source_type: str, content: str
) -> KnowledgeDocument:
    vec = embed_text(f"{title}\n{content}")
    doc = KnowledgeDocument(
        org_id=org_id,
        title=title.strip(),
        source_type=source_type,
        content=content.strip(),
        embedding_json=json.dumps(vec),
        created_by=user_id,
    )
    db.add(doc)
    db.flush()
    return doc


def search_knowledge(db: Session, org_id: str, query: str, top_k: int = 3) -> list[dict]:
    q_vec = embed_text(query)
    docs = db.query(KnowledgeDocument).filter(KnowledgeDocument.org_id == org_id).all()
    scored: list[tuple[float, KnowledgeDocument]] = []
    for doc in docs:
        try:
            d_vec = json.loads(doc.embedding_json)
        except (ValueError, TypeError):
            d_vec = embed_text(f"{doc.title}\n{doc.content}")
        score = cosine_similarity(q_vec, d_vec)
        scored.append((score, doc))
    scored.sort(key=lambda item: item[0], reverse=True)
    results = []
    for score, doc in scored[:top_k]:
        snippet = doc.content[:240] + ("..." if len(doc.content) > 240 else "")
        results.append({
            "id": doc.id,
            "title": doc.title,
            "source_type": doc.source_type,
            "score": round(score, 3),
            "snippet": snippet,
        })
    return results
