def test_preflight_allows_configured_origin(client):
    response = client.options(
        "/api/v1/leads",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type,x-organization-id",
        },
    )
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
    allowed = response.headers.get("access-control-allow-headers", "").lower()
    assert "x-organization-id" in allowed


def test_unknown_origin_is_not_allowed(client):
    response = client.options(
        "/api/v1/leads",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert response.headers.get("access-control-allow-origin") != "https://evil.example"
