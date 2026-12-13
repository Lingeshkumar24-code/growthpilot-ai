from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from app import models  # noqa: F401  (registers tables with Base)
from app.api import (
    agents, analytics, audit, auth, campaigns, content, invitations, leads, members, organizations,
    outreach, pipeline, tasks,
)
from app.core.config import settings
from app.db import Base, engine
from app.schemas import LeadScoreRequest
from app.services.lead_scoring import score_lead
from app.services.llm import request_has_live_access, valid_access_code


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="GrowthPilot AI API", version="0.8.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Organization-Id", "X-GrowthPilot-AI-Access"],
)


@app.middleware("http")
async def scope_live_ai_access(request: Request, call_next):
    scoped = request_has_live_access.set(valid_access_code(request.headers.get("X-GrowthPilot-AI-Access", "")))
    try:
        return await call_next(request)
    finally:
        request_has_live_access.reset(scoped)


for module in (auth, organizations, leads, audit, invitations, members, pipeline, tasks,
               outreach, content, campaigns, analytics, agents):
    app.include_router(module.router)
app.include_router(content.social_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": app.version}


@app.post("/api/v1/leads/score")
def score(payload: LeadScoreRequest) -> dict:
    """Stateless scoring for previewing factors without saving a lead."""
    try:
        return score_lead(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
