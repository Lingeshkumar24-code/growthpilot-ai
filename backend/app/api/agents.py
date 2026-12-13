from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.graph import MAX_MESSAGE_CHARS, graph_shape, run_request
from app.db import get_db
from app.deps import get_membership
from app.models import Membership

router = APIRouter(prefix="/api/v1/agents", tags=["agents"])


class AgentRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)


@router.post("/run")
def run_agent(
    payload: AgentRequest,
    membership: Membership = Depends(get_membership),
    db: Session = Depends(get_db),
) -> dict:
    """Runs the LangGraph supervisor. Any member can ask; each specialist checks the caller's permission."""
    return run_request(db, membership, payload.message)


@router.get("/graph")
def agent_graph(
    membership: Membership = Depends(get_membership),
    db: Session = Depends(get_db),
) -> dict:
    """The compiled graph's nodes and edges, read from LangGraph itself."""
    return graph_shape(db, membership)
