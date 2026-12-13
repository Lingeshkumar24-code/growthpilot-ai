import datetime as dt
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

LeadStage = Literal["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"]
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
Factor = Optional[float]


class RegisterIn(BaseModel):
    email: str = Field(pattern=EMAIL_PATTERN, max_length=320)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=200)
    organization_name: str = Field(min_length=1, max_length=200)


class LoginIn(BaseModel):
    email: str = Field(max_length=320)
    password: str = Field(max_length=128)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    name: str


class LeadIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: Optional[str] = Field(None, pattern=EMAIL_PATTERN, max_length=320)
    company: Optional[str] = Field(None, max_length=200)
    source: Optional[str] = Field(None, max_length=100)
    stage: LeadStage = "new"
    notes: Optional[str] = Field(None, max_length=5000)
    profile_fit: Factor = Field(None, ge=0, le=100)
    engagement: Factor = Field(None, ge=0, le=100)
    purchase_intent: Factor = Field(None, ge=0, le=100)
    budget_suitability: Factor = Field(None, ge=0, le=100)
    recent_activity: Factor = Field(None, ge=0, le=100)


class LeadUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    email: Optional[str] = Field(None, pattern=EMAIL_PATTERN, max_length=320)
    company: Optional[str] = Field(None, max_length=200)
    source: Optional[str] = Field(None, max_length=100)
    stage: Optional[LeadStage] = None
    notes: Optional[str] = Field(None, max_length=5000)
    profile_fit: Factor = Field(None, ge=0, le=100)
    engagement: Factor = Field(None, ge=0, le=100)
    purchase_intent: Factor = Field(None, ge=0, le=100)
    budget_suitability: Factor = Field(None, ge=0, le=100)
    recent_activity: Factor = Field(None, ge=0, le=100)


class LeadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: Optional[str]
    company: Optional[str]
    source: Optional[str]
    stage: str
    notes: Optional[str]
    profile_fit: Optional[float]
    engagement: Optional[float]
    purchase_intent: Optional[float]
    budget_suitability: Optional[float]
    recent_activity: Optional[float]
    score: Optional[float]
    classification: Optional[str]
    created_at: dt.datetime
    updated_at: dt.datetime


class LeadList(BaseModel):
    items: list[LeadOut]
    total: int
    limit: int
    offset: int


class LeadScoreRequest(BaseModel):
    profile_fit: Factor = Field(None, ge=0, le=100)
    engagement: Factor = Field(None, ge=0, le=100)
    purchase_intent: Factor = Field(None, ge=0, le=100)
    budget_suitability: Factor = Field(None, ge=0, le=100)
    recent_activity: Factor = Field(None, ge=0, le=100)


class InvitationIn(BaseModel):
    email: str = Field(pattern=EMAIL_PATTERN, max_length=320)
    role: str = Field(max_length=32)


class AcceptInvitationIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class RoleChangeIn(BaseModel):
    role: str = Field(max_length=32)


class ActivityIn(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    type: str
    body: Optional[str]
    from_stage: Optional[str]
    to_stage: Optional[str]
    actor_id: Optional[str]
    created_at: dt.datetime


class ActivityList(BaseModel):
    items: list[ActivityOut]
    total: int
    limit: int
    offset: int


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    due_at: Optional[dt.datetime] = None
    assignee_id: Optional[str] = Field(None, max_length=36)
    lead_id: Optional[str] = Field(None, max_length=36)


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    due_at: Optional[dt.datetime] = None
    assignee_id: Optional[str] = Field(None, max_length=36)
    lead_id: Optional[str] = Field(None, max_length=36)
    completed: Optional[bool] = None


class ContentIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content_type: str = Field(max_length=32)
    audience: Optional[str] = Field(None, max_length=200)
    tone: Optional[str] = Field(None, max_length=64)
    keywords: Optional[str] = Field(None, max_length=300)
    objective: Optional[str] = Field(None, max_length=200)
    cta: Optional[str] = Field(None, max_length=200)
    body: Optional[str] = Field(None, max_length=20000)


class ContentUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    body: Optional[str] = Field(None, min_length=1, max_length=20000)


class SocialPostIn(BaseModel):
    platform: str = Field(max_length=16)
    body: str = Field(min_length=1, max_length=5000)
    scheduled_for: Optional[dt.datetime] = None
    campaign_id: Optional[str] = Field(None, max_length=36)


class SchedulePostIn(BaseModel):
    scheduled_for: dt.datetime


class CampaignChannel(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    weight: int = Field(ge=1, le=100)


class CampaignIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    product: Optional[str] = Field(None, max_length=200)
    audience: Optional[str] = Field(None, max_length=200)
    objective: Optional[str] = Field(None, max_length=200)
    budget_cents: int = Field(ge=0, le=10_000_000_000)
    currency: str = Field(default="USD", pattern="^[A-Z]{3}$")
    duration_days: int = Field(default=30, ge=1, le=365)
    channels: list[CampaignChannel] = Field(min_length=1, max_length=8)
