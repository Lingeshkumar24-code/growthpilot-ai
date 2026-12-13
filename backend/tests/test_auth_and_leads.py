from app.core.security import hash_password, verify_password

PASSWORD = "correct-horse-battery"


def register(client, email, org="Acme"):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": PASSWORD, "name": "Test User", "organization_name": org},
    )
    assert response.status_code == 201, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def org_headers(client, auth):
    orgs = client.get("/api/v1/organizations", headers=auth).json()
    return {**auth, "X-Organization-Id": orgs[0]["id"]}


def test_password_hashing_is_salted_and_verifiable():
    stored = hash_password(PASSWORD)
    assert PASSWORD not in stored
    assert verify_password(PASSWORD, stored)
    assert not verify_password("wrong-password!", stored)
    assert hash_password(PASSWORD) != stored


def test_register_login_and_me(client):
    auth = register(client, "owner@example.com")
    assert client.get("/api/v1/auth/me", headers=auth).json()["email"] == "owner@example.com"

    login = client.post("/api/v1/auth/login", json={"email": "OWNER@example.com", "password": PASSWORD})
    assert login.status_code == 200
    assert login.json()["access_token"]


def test_duplicate_registration_rejected(client):
    register(client, "dup@example.com")
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "dup@example.com", "password": PASSWORD, "name": "X", "organization_name": "Y"},
    )
    assert response.status_code == 409


def test_wrong_password_rejected(client):
    register(client, "user@example.com")
    response = client.post("/api/v1/auth/login", json={"email": "user@example.com", "password": "nope-nope-nope"})
    assert response.status_code == 401


def test_protected_routes_require_token(client):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/leads", headers={"X-Organization-Id": "x"}).status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_lead_crud_with_scoring(client):
    headers = org_headers(client, register(client, "crud@example.com"))

    created = client.post(
        "/api/v1/leads",
        headers=headers,
        json={"name": "Priya", "email": "Priya@Example.com", "purchase_intent": 90, "engagement": 80},
    )
    assert created.status_code == 201
    lead = created.json()
    assert lead["email"] == "priya@example.com"
    assert lead["classification"] == "hot"
    assert lead["stage"] == "new"

    fetched = client.get(f"/api/v1/leads/{lead['id']}", headers=headers)
    assert fetched.json()["score"] == lead["score"]

    updated = client.patch(f"/api/v1/leads/{lead['id']}", headers=headers, json={"purchase_intent": 5, "engagement": 5, "stage": "contacted"})
    assert updated.json()["classification"] == "cold"
    assert updated.json()["stage"] == "contacted"

    assert client.delete(f"/api/v1/leads/{lead['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/v1/leads/{lead['id']}", headers=headers).status_code == 404


def test_duplicate_lead_email_rejected_within_org(client):
    headers = org_headers(client, register(client, "dupe@example.com"))
    payload = {"name": "A", "email": "same@example.com"}
    assert client.post("/api/v1/leads", headers=headers, json=payload).status_code == 201
    assert client.post("/api/v1/leads", headers=headers, json=payload).status_code == 409


def test_list_filters_and_pagination(client):
    headers = org_headers(client, register(client, "list@example.com"))
    client.post("/api/v1/leads", headers=headers, json={"name": "Alpha", "company": "Zeta Corp", "stage": "won"})
    client.post("/api/v1/leads", headers=headers, json={"name": "Beta", "stage": "new"})
    client.post("/api/v1/leads", headers=headers, json={"name": "Gamma", "stage": "won"})

    won = client.get("/api/v1/leads?stage=won", headers=headers).json()
    assert won["total"] == 2

    search = client.get("/api/v1/leads?q=zeta", headers=headers).json()
    assert search["total"] == 1 and search["items"][0]["name"] == "Alpha"

    page = client.get("/api/v1/leads?limit=2&offset=0", headers=headers).json()
    assert page["total"] == 3 and len(page["items"]) == 2


def test_invalid_lead_input_rejected(client):
    headers = org_headers(client, register(client, "bad@example.com"))
    assert client.post("/api/v1/leads", headers=headers, json={"name": "A", "profile_fit": 150}).status_code == 422
    assert client.post("/api/v1/leads", headers=headers, json={"name": "A", "stage": "bogus"}).status_code == 422
    assert client.post("/api/v1/leads", headers=headers, json={"name": ""}).status_code == 422


def test_tenant_isolation(client):
    owner_headers = org_headers(client, register(client, "tenant-a@example.com", org="Company A"))
    other_headers = org_headers(client, register(client, "tenant-b@example.com", org="Company B"))

    lead = client.post("/api/v1/leads", headers=owner_headers, json={"name": "Secret Lead", "email": "s@example.com"}).json()
    lead_id = lead["id"]

    # Other tenant cannot see, list, edit or delete the lead.
    assert client.get(f"/api/v1/leads/{lead_id}", headers=other_headers).status_code == 404
    assert client.get("/api/v1/leads", headers=other_headers).json()["total"] == 0
    assert client.patch(f"/api/v1/leads/{lead_id}", headers=other_headers, json={"name": "Hacked"}).status_code == 404
    assert client.delete(f"/api/v1/leads/{lead_id}", headers=other_headers).status_code == 404

    # Using a foreign organization id with your own token is rejected.
    owner_org = client.get("/api/v1/organizations", headers=owner_headers).json()[0]["id"]
    cross = {**other_headers, "X-Organization-Id": owner_org}
    assert client.get("/api/v1/leads", headers=cross).status_code == 404

    # Owner still has access.
    assert client.get(f"/api/v1/leads/{lead_id}", headers=owner_headers).json()["name"] == "Secret Lead"


def test_name_cannot_be_nulled(client):
    headers = org_headers(client, register(client, "null@example.com"))
    lead_id = client.post("/api/v1/leads", headers=headers, json={"name": "Keep"}).json()["id"]
    assert client.patch(f"/api/v1/leads/{lead_id}", headers=headers, json={"name": None}).status_code == 422
