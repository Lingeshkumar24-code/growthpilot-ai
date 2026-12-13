from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_score_endpoint_returns_classification():
    response = client.post("/api/v1/leads/score", json={"purchase_intent": 90, "engagement": 80})
    assert response.status_code == 200
    body = response.json()
    assert body["classification"] == "hot"
    assert body["method"] == "weighted_rules_v1"


def test_score_endpoint_rejects_out_of_range():
    response = client.post("/api/v1/leads/score", json={"profile_fit": 500})
    assert response.status_code == 422


def test_score_endpoint_rejects_empty_payload():
    response = client.post("/api/v1/leads/score", json={})
    assert response.status_code == 422
