from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app import models  # noqa: F401  (registers tables with Base)
from app.api import (
    agents, analytics, audit, auth, campaigns, content, integrations, invitations, knowledge, leads, members,
    organizations, outreach, pipeline, tasks,
)
from app.core.config import settings
from app.db import Base, engine
from app.schemas import LeadScoreRequest
from app.services.lead_scoring import score_lead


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
    allow_headers=["Authorization", "Content-Type", "X-Organization-Id"],
)
for module in (auth, organizations, leads, audit, invitations, members, pipeline, tasks,
               outreach, content, campaigns, analytics, agents, knowledge, integrations):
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
