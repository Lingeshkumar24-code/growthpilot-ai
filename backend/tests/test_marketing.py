import uuid

from app.services.allocation import allocate_budget
from app.services.templates import content_body, followup_draft
from tests.helpers import invite_member, owner_headers


def new_email(prefix="lead"):
    return f"{prefix}-{uuid.uuid4().hex[:8]}@example.com"


def make_lead(client, headers, **extra):
    payload = {"name": "Ravi Kumar", "email": new_email(), "company": "Initech"}
    payload.update(extra)
    response = client.post("/api/v1/leads", headers=headers, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


# ---------- allocation and templates ----------

def test_allocation_always_sums_to_budget():
    for budget in [0, 1, 999, 100_000, 123_457]:
        for weights in [[50, 30, 20], [33, 33, 34], [1, 1, 1, 97]]:
            shares = allocate_budget(budget, weights)
            assert sum(shares) == budget
            assert all(s >= 0 for s in shares)


def test_allocation_rejects_bad_weights():
    import pytest
    with pytest.raises(ValueError):
        allocate_budget(100, [])
    with pytest.raises(ValueError):
        allocate_budget(100, [0, 10])


def test_templates_leave_placeholders_not_invented_facts():
    body = content_body("press_release", "Launch", None, None, None, None, None, "Acme")
    assert "[" in body and "FOR IMMEDIATE RELEASE" in body
    subject, text = followup_draft("Ravi Kumar", "Initech", "Acme", None)
    assert subject == "Following up on Initech"
    assert text.startswith("Hi Ravi,")
    assert "[Reply STOP" in text


# ---------- campaigns ----------

def test_campaign_budget_split_and_strategy(client):
    owner = owner_headers(client, "camp-owner@example.com")
    response = client.post("/api/v1/campaigns", headers=owner, json={
        "name": "Spring push", "budget_cents": 100_001, "duration_days": 30,
        "channels": [{"name": "Email", "weight": 50}, {"name": "LinkedIn", "weight": 30}, {"name": "Search", "weight": 20}],
    })
    assert response.status_code == 201, response.text
    body = response.json()
    amounts = [item["amount_cents"] for item in body["allocation"]]
    assert sum(amounts) == 100_001
    assert body["strategy"]["source"] == "template"
    assert body["status"] == "draft"


def test_campaign_weights_must_total_100(client):
    owner = owner_headers(client, "camp-weights@example.com")
    response = client.post("/api/v1/campaigns", headers=owner, json={
        "name": "Bad", "budget_cents": 1000,
        "channels": [{"name": "Email", "weight": 60}, {"name": "Search", "weight": 30}],
    })
    assert response.status_code == 422
    assert "add up to 100" in response.json()["detail"]


def test_campaign_approval_needs_a_different_person(client):
    owner = owner_headers(client, "camp-approve-owner@example.com")
    admin = invite_member(client, owner, "camp-approve-admin@example.com", "admin")
    campaign = client.post("/api/v1/campaigns", headers=owner, json={
        "name": "Q3", "budget_cents": 5000, "channels": [{"name": "Email", "weight": 100}],
    }).json()
    assert client.post(f"/api/v1/campaigns/{campaign['id']}/approve", headers=owner).status_code == 403
    approved = client.post(f"/api/v1/campaigns/{campaign['id']}/approve", headers=admin)
    assert approved.status_code == 200 and approved.json()["status"] == "approved"


# ---------- outreach ----------

def test_follow_up_requires_approval_then_records_mock_send(client):
    owner = owner_headers(client, "out-owner@example.com")
    manager = invite_member(client, owner, "out-manager@example.com", "marketing_manager")
    lead = make_lead(client, owner)

    draft = client.post("/api/v1/outreach/drafts/generate", headers=owner, json={"lead_id": lead["id"]}).json()
    assert draft["source"] == "template" and draft["status"] == "draft"

    # Not approved yet: cannot send.
    assert client.post(f"/api/v1/outreach/drafts/{draft['id']}/send", headers=manager).status_code == 409
    # Author cannot approve their own draft.
    assert client.post(f"/api/v1/outreach/drafts/{draft['id']}/approve", headers=owner).status_code == 403

    approved = client.post(f"/api/v1/outreach/drafts/{draft['id']}/approve", headers=manager)
    assert approved.status_code == 200 and approved.json()["status"] == "approved"

    sent = client.post(f"/api/v1/outreach/drafts/{draft['id']}/send", headers=manager).json()
    assert sent["status"] == "sent_mock" and sent["transport"] == "mock"
    assert "Nothing was sent" in sent["message"]

    # Idempotent: a second send does not duplicate the record.
    again = client.post(f"/api/v1/outreach/drafts/{draft['id']}/send", headers=manager)
    assert again.status_code == 200 and again.json()["status"] == "sent_mock"


def test_suppressed_address_cannot_be_sent(client):
    owner = owner_headers(client, "sup-owner@example.com")
    manager = invite_member(client, owner, "sup-manager@example.com", "marketing_manager")
    lead = make_lead(client, owner)
    draft = client.post("/api/v1/outreach/drafts/generate", headers=owner, json={"lead_id": lead["id"]}).json()
    client.post(f"/api/v1/outreach/drafts/{draft['id']}/approve", headers=manager)

    client.post("/api/v1/outreach/suppression", headers=owner, json={"email": lead["email"].upper()})
    response = client.post(f"/api/v1/outreach/drafts/{draft['id']}/send", headers=manager)
    assert response.status_code == 422
    assert "suppression" in response.json()["detail"]


def test_lead_without_email_cannot_be_sent(client):
    owner = owner_headers(client, "noemail-owner@example.com")
    manager = invite_member(client, owner, "noemail-manager@example.com", "marketing_manager")
    lead = make_lead(client, owner, email=None)
    draft = client.post("/api/v1/outreach/drafts", headers=owner, json={"lead_id": lead["id"], "subject": "Hi", "body": "Hello"}).json()
    client.post(f"/api/v1/outreach/drafts/{draft['id']}/approve", headers=manager)
    assert client.post(f"/api/v1/outreach/drafts/{draft['id']}/send", headers=manager).status_code == 422


def test_outreach_roles(client):
    owner = owner_headers(client, "out-roles-owner@example.com")
    rep = invite_member(client, owner, "out-roles-rep@example.com", "sales_rep")
    analyst = invite_member(client, owner, "out-roles-analyst@example.com", "analyst")
    manager = invite_member(client, owner, "out-roles-manager@example.com", "marketing_manager")
    lead = make_lead(client, owner)

    assert client.post("/api/v1/outreach/drafts/generate", headers=rep, json={"lead_id": lead["id"]}).status_code == 201
    assert client.post("/api/v1/outreach/drafts/generate", headers=analyst, json={"lead_id": lead["id"]}).status_code == 403
    rep_draft = client.get("/api/v1/outreach/drafts", headers=rep).json()["items"][0]
    # Sales reps draft but cannot approve or send.
    assert client.post(f"/api/v1/outreach/drafts/{rep_draft['id']}/approve", headers=rep).status_code == 403
    assert client.post(f"/api/v1/outreach/drafts/{rep_draft['id']}/approve", headers=manager).status_code == 200
    assert client.post(f"/api/v1/outreach/drafts/{rep_draft['id']}/send", headers=rep).status_code == 403


def test_outreach_draft_in_other_org_is_rejected(client):
    owner = owner_headers(client, "out-iso-owner@example.com")
    other = owner_headers(client, "out-iso-other@example.com")
    lead = make_lead(client, owner)
    response = client.post("/api/v1/outreach/drafts", headers=other, json={"lead_id": lead["id"], "subject": "x", "body": "y"})
    assert response.status_code == 422


# ---------- content studio ----------

def test_content_generation_versions_and_approval(client):
    owner = owner_headers(client, "content-owner@example.com")
    editor = invite_member(client, owner, "content-editor@example.com", "marketing_manager")

    item = client.post("/api/v1/content", headers=owner, json={
        "title": "Spring offer", "content_type": "linkedin_post", "audience": "small cafes",
        "tone": "warm", "keywords": "coffee, loyalty", "cta": "Book a call",
    }).json()
    assert item["status"] == "draft" and "coffee" in item["body"] and "[" in item["body"]

    detail = client.get(f"/api/v1/content/{item['id']}", headers=owner).json()
    assert len(detail["versions"]) == 1 and detail["versions"][0]["source"] == "template"

    client.post(f"/api/v1/content/{item['id']}/regenerate", headers=owner)
    detail = client.get(f"/api/v1/content/{item['id']}", headers=owner).json()
    assert len(detail["versions"]) == 2

    # Author cannot approve; another editor can.
    assert client.post(f"/api/v1/content/{item['id']}/approve", headers=owner).status_code == 403
    approved = client.post(f"/api/v1/content/{item['id']}/approve", headers=editor).json()
    assert approved["status"] == "approved" and approved["approved_by"]

    # Editing the body creates a new version and clears approval.
    edited = client.patch(f"/api/v1/content/{item['id']}", headers=owner, json={"body": "Our new copy"}).json()
    assert edited["status"] == "draft" and edited["body"] == "Our new copy"
    assert len(client.get(f"/api/v1/content/{item['id']}", headers=owner).json()["versions"]) == 3


def test_unknown_content_type_rejected(client):
    owner = owner_headers(client, "content-type-owner@example.com")
    response = client.post("/api/v1/content", headers=owner, json={"title": "x", "content_type": "hologram"})
    assert response.status_code == 422


def test_sales_rep_cannot_write_content(client):
    owner = owner_headers(client, "content-rep-owner@example.com")
    rep = invite_member(client, owner, "content-rep@example.com", "sales_rep")
    assert client.post("/api/v1/content", headers=rep, json={"title": "x", "content_type": "blog"}).status_code == 403


# ---------- social planner ----------

def test_social_post_lifecycle_is_manual_publishing_only(client):
    owner = owner_headers(client, "social-owner@example.com")
    editor = invite_member(client, owner, "social-editor@example.com", "marketing_manager")

    post = client.post("/api/v1/social/posts", headers=owner, json={
        "platform": "linkedin", "body": "Hello from the planner",
        "scheduled_for": "2030-05-02T09:00:00+00:00",
    }).json()
    assert post["status"] == "draft"

    # Cannot schedule before approval, cannot mark published before scheduling.
    assert client.post(f"/api/v1/social/posts/{post['id']}/schedule", headers=owner, json={"scheduled_for": "2030-05-03T09:00:00Z"}).status_code == 409
    assert client.post(f"/api/v1/social/posts/{post['id']}/mark-published", headers=editor).status_code == 409

    assert client.post(f"/api/v1/social/posts/{post['id']}/approve", headers=editor).json()["status"] == "approved"
    scheduled = client.post(f"/api/v1/social/posts/{post['id']}/schedule", headers=editor, json={"scheduled_for": "2030-05-03T09:00:00Z"}).json()
    assert scheduled["status"] == "scheduled"

    published = client.post(f"/api/v1/social/posts/{post['id']}/mark-published", headers=editor).json()
    assert published["status"] == "published_manually" and published["marked_published_at"]


def test_social_calendar_range_and_export(client):
    owner = owner_headers(client, "cal-owner@example.com")
    client.post("/api/v1/social/posts", headers=owner, json={"platform": "x", "body": "May post", "scheduled_for": "2030-05-10T10:00:00Z"})
    client.post("/api/v1/social/posts", headers=owner, json={"platform": "instagram", "body": "June post", "scheduled_for": "2030-06-10T10:00:00Z"})
    client.post("/api/v1/social/posts", headers=owner, json={"platform": "facebook", "body": "=DANGER()"})

    may = client.get("/api/v1/social/calendar?start=2030-05-01&end=2030-05-31", headers=owner).json()["items"]
    assert [p["body"] for p in may] == ["May post"]

    export = client.get("/api/v1/social/calendar/export", headers=owner)
    assert export.status_code == 200 and export.headers["content-type"].startswith("text/csv")
    assert "'=DANGER()" in export.text


def test_unknown_platform_rejected(client):
    owner = owner_headers(client, "platform-owner@example.com")
    assert client.post("/api/v1/social/posts", headers=owner, json={"platform": "myspace", "body": "x"}).status_code == 422


# ---------- analytics and score explanation ----------

def test_analytics_uses_real_records_and_handles_zero_denominators(client):
    owner = owner_headers(client, "an-owner@example.com")
    empty = client.get("/api/v1/analytics/summary", headers=owner).json()
    assert empty["leads"]["total"] == 0
    assert empty["leads"]["conversion_rate_percent"] is None

    client.post("/api/v1/leads", headers=owner, json={"name": "A", "source": "referral", "stage": "won"})
    client.post("/api/v1/leads", headers=owner, json={"name": "B", "source": "referral", "stage": "lost"})
    client.post("/api/v1/leads", headers=owner, json={"name": "C", "stage": "qualified", "purchase_intent": 90, "engagement": 80})

    data = client.get("/api/v1/analytics/summary", headers=owner).json()
    assert data["leads"]["total"] == 3
    assert data["leads"]["by_stage"]["won"] == 1 and data["leads"]["by_stage"]["qualified"] == 1
    assert data["leads"]["conversion_rate_percent"] == 50.0
    sources = {s["source"]: s["count"] for s in data["leads"]["sources"]}
    assert sources == {"referral": 2, "unknown": 1}
    assert data["leads"]["by_classification"]["unscored"] == 2


def test_analytics_date_range_filters_leads(client):
    owner = owner_headers(client, "an-range-owner@example.com")
    client.post("/api/v1/leads", headers=owner, json={"name": "Now"})
    future = client.get("/api/v1/analytics/summary?from=2999-01-01", headers=owner).json()
    assert future["leads"]["total"] == 0
    assert future["range"]["from"] == "2999-01-01"


def test_analytics_is_tenant_isolated(client):
    owner = owner_headers(client, "an-iso-owner@example.com")
    other = owner_headers(client, "an-iso-other@example.com")
    client.post("/api/v1/leads", headers=owner, json={"name": "Secret", "stage": "won"})
    assert client.get("/api/v1/analytics/summary", headers=other).json()["leads"]["total"] == 0


def test_analytics_roles(client):
    owner = owner_headers(client, "an-roles-owner@example.com")
    rep = invite_member(client, owner, "an-roles-rep@example.com", "sales_rep")
    analyst = invite_member(client, owner, "an-roles-analyst@example.com", "analyst")
    assert client.get("/api/v1/analytics/summary", headers=analyst).status_code == 200
    assert client.get("/api/v1/analytics/summary", headers=rep).status_code == 403


def test_score_explanation_lists_contributions_and_signals(client):
    owner = owner_headers(client, "explain-owner@example.com")
    lead = make_lead(client, owner, profile_fit=90, engagement=30, purchase_intent=70)
    explanation = client.get(f"/api/v1/leads/{lead['id']}/score", headers=owner).json()
    assert explanation["score"] == lead["score"]
    assert set(explanation["contributions"]) == {"profile_fit", "engagement", "purchase_intent"}
    assert "profile_fit" in explanation["positive_signals"]
    assert "engagement" in explanation["negative_signals"]
    assert explanation["calibrated_probability"] is None
    assert explanation["missing_factors"] == ["budget_suitability", "recent_activity"]


def test_score_explanation_without_factors(client):
    owner = owner_headers(client, "explain-none-owner@example.com")
    lead = make_lead(client, owner)
    explanation = client.get(f"/api/v1/leads/{lead['id']}/score", headers=owner).json()
    assert explanation["score"] is None
    assert explanation["contributions"] == {}
