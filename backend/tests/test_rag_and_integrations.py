"""Tests for RAG knowledge base, Research specialist agent, webhooks, and CRM sync."""

import httpx
from tests.helpers import owner_headers
from app.services import llm


def test_knowledge_rag_and_research_agent(client):
    headers = owner_headers(client, "owner@rag.example")

    graph = client.get("/api/v1/agents/graph", headers=headers)
    assert graph.status_code == 200
    assert "research" in graph.json()["nodes"]

    doc = client.post(
        "/api/v1/knowledge",
        headers=headers,
        json={
            "title": "Pricing & ICP",
            "source_type": "product",
            "content": "GrowthPilot targets B2B SaaS teams with 10 to 50 employees looking to automate lead scoring.",
        },
    )
    assert doc.status_code == 201

    search = client.post("/api/v1/knowledge/search", headers=headers, json={"query": "B2B SaaS lead scoring", "top_k": 3})
    assert search.status_code == 200
    assert len(search.json()["items"]) == 1
    assert search.json()["items"][0]["title"] == "Pricing & ICP"

    run = client.post(
        "/api/v1/agents/run",
        headers=headers,
        json={"message": "Research our ICP and pricing in the knowledge base"},
    )
    assert run.status_code == 200
    body = run.json()
    assert body["intent"] == "research"
    assert body["status"] == "done"
    assert "Pricing & ICP" in body["result"]["summary"]


def test_research_agent_with_mock_openrouter_llm(client):
    headers = owner_headers(client, "owner2@rag.example")
    client.post(
        "/api/v1/knowledge",
        headers=headers,
        json={"title": "Q4 Competitor Note", "source_type": "research", "content": "Competitor X lacks LangGraph routing."},
    )

    def handler(request: httpx.Request) -> httpx.Response:
        payload = request.read().decode("utf-8")
        if "Reply with exactly one label" in payload:
            return httpx.Response(200, json={"choices": [{"message": {"content": "research"}}]})
        return httpx.Response(200, json={"choices": [{"message": {"content": "Competitor X lacks LangGraph routing."}}]})

    provider = llm.OpenAICompatibleProvider(
        "https://openrouter.ai/api/v1", "test-key", "openai/gpt-4o-mini", transport=httpx.MockTransport(handler)
    )
    llm.set_provider(provider)
    try:
        run = client.post("/api/v1/agents/run", headers=headers, json={"message": "Research competitor X"})
        assert run.status_code == 200
        body = run.json()
        assert body["intent"] == "research"
        assert body["result"]["source"] == "llm"
        assert "Competitor X" in body["result"]["summary"]
    finally:
        llm.set_provider(None)


def test_webhooks_crm_sync_and_status(client):
    headers = owner_headers(client, "owner@hooks.example")

    hook = client.post(
        "/api/v1/integrations/webhooks",
        headers=headers,
        json={"name": "n8n Lead Trigger", "url": "https://n8n.example.com/webhook/lead", "events": "lead.created"},
    )
    assert hook.status_code == 201

    inbound = client.post(
        "/api/v1/integrations/webhooks/inbound/lead",
        headers=headers,
        json={"name": "Neha Verma", "email": "neha@example.com", "company": "FinCo", "engagement": 80, "purchase_intent": 90},
    )
    assert inbound.status_code == 201
    assert inbound.json()["created"] is True
    assert inbound.json()["score"] is not None

    sync = client.post(
        "/api/v1/integrations/crm/sync",
        headers=headers,
        json={
            "leads": [
                {"name": "Neha Verma", "email": "neha@example.com", "company": "FinCo Updated"},
                {"name": "Arjun Mehta", "email": "arjun@example.com", "company": "RetailCo"},
            ]
        },
    )
    assert sync.status_code == 200
    assert sync.json() == {"created": 1, "updated": 1}

    status = client.get("/api/v1/integrations/status", headers=headers)
    assert status.status_code == 200
    assert status.json()["active_webhooks"] == 1
    assert "brightdata_configured" in status.json()


def test_brightdata_scraper_and_research_agent_url(client, monkeypatch):
    from app.services import scraper

    def fake_scrape(url: str, transport=None):
        return {
            "url": url,
            "title": "Competitor Pricing Page",
            "content": "Competitor offers enterprise plans starting at $299/month.",
            "provider": "brightdata",
        }

    monkeypatch.setattr(scraper, "scrape_url", fake_scrape)
    headers = owner_headers(client, "owner@scrape.example")

    resp = client.post(
        "/api/v1/knowledge/scrape",
        headers=headers,
        json={"url": "https://example.com/pricing", "save_to_rag": True},
    )
    assert resp.status_code == 201
    assert resp.json()["provider"] == "brightdata"
    assert resp.json()["document_id"] is not None

    run = client.post(
        "/api/v1/agents/run",
        headers=headers,
        json={"message": "Research https://example.com/pricing for competitor pricing"},
    )
    assert run.status_code == 200
    body = run.json()
    assert body["intent"] == "research"
    assert body["result"]["scraped"]["provider"] == "brightdata"
    assert "Competitor Pricing Page" in body["result"]["summary"]


def test_detailed_analytics_report(client):
    headers = owner_headers(client, "owner@report.example")
    client.post(
        "/api/v1/leads",
        headers=headers,
        json={"name": "Priya Nair", "email": "priya@example.com", "company": "CloudCorp", "engagement": 90, "purchase_intent": 85},
    )
    rep = client.get("/api/v1/analytics/report", headers=headers)
    assert rep.status_code == 200
    data = rep.json()
    assert data["kpis"]["total_leads"] == 1
    assert data["kpis"]["scored_leads"] == 1
    assert len(data["top_leads"]) == 1
    assert "# " in data["markdown"]
    assert len(data["recommendations"]) >= 1


def test_viral_caption_hashtags_and_mentions_kit(client):
    headers = owner_headers(client, "owner@viral.example")
    resp = client.post(
        "/api/v1/content/viral-kit",
        headers=headers,
        json={
            "topic": "AI Lead Scoring",
            "platform": "instagram",
            "audience": "B2B founders",
            "tone": "Bold & Viral",
            "keywords": "AI marketing, lead scoring",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["hooks"]) == 3
    assert len(body["hashtags"]) >= 6
    assert any(h.startswith("#") for h in body["hashtags"])
    assert len(body["mentions"]) >= 2
    assert "#" in body["caption"]


def test_load_demo_pipeline_data(client):
    headers = owner_headers(client, "owner@demo.example")
    resp = client.post("/api/v1/pipeline/demo", headers=headers)
    assert resp.status_code == 201
    assert resp.json()["leads_created"] == 7

    board = client.get("/api/v1/pipeline", headers=headers)
    assert board.status_code == 200
    assert board.json()["total"] == 7

    # Calling demo a second time is idempotent
    resp2 = client.post("/api/v1/pipeline/demo", headers=headers)
    assert resp2.status_code == 201
    assert resp2.json()["leads_created"] == 0
