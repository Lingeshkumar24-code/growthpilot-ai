import csv
import io

from app.models import Membership

PASSWORD = "correct-horse-battery"

IMPORT_CSV = """name,email,company,purchase_intent,engagement,stage
Ana,ana@example.com,Acme,90,80,qualified
Ben,BEN@example.com,,20,10,
,nobody@example.com,,,,
Cy,ana@example.com,,50,50,
Dee,dee@example.com,Co,abc,,
"""


def register(client, email, org="Acme"):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": PASSWORD, "name": "Test User", "organization_name": org},
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def owner_headers(client, email):
    auth = register(client, email)
    org_id = client.get("/api/v1/organizations", headers=auth).json()[0]["id"]
    return {**auth, "X-Organization-Id": org_id}


def add_member(client, owner, email, role):
    """Create a user with their own org, then grant membership in the owner's org with the given role."""
    auth = register(client, email, org="Elsewhere")
    user_id = client.get("/api/v1/auth/me", headers=auth).json()["id"]
    db = client.testing_session()
    db.add(Membership(user_id=user_id, org_id=owner["X-Organization-Id"], role=role))
    db.commit()
    db.close()
    return {**auth, "X-Organization-Id": owner["X-Organization-Id"]}


def upload(client, headers, content, filename="leads.csv"):
    return client.post(
        "/api/v1/leads/import",
        headers=headers,
        files={"file": (filename, content.encode("utf-8"), "text/csv")},
    )


def test_csv_import_reports_validation_and_duplicates(client):
    headers = owner_headers(client, "import@example.com")
    response = upload(client, headers, IMPORT_CSV)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["imported"] == 2
    assert body["skipped"] == 3
    assert [issue["row"] for issue in body["issues"]] == [4, 5, 6]
    reasons = {issue["row"]: issue["reason"] for issue in body["issues"]}
    assert reasons[5] == "duplicate email"
    assert "purchase_intent" in reasons[6]

    leads = client.get("/api/v1/leads?limit=100", headers=headers).json()["items"]
    emails = {lead["email"] for lead in leads}
    assert emails == {"ana@example.com", "ben@example.com"}
    ana = next(lead for lead in leads if lead["email"] == "ana@example.com")
    assert ana["classification"] == "hot"
    assert ana["stage"] == "qualified"


def test_reimport_skips_existing_emails(client):
    headers = owner_headers(client, "reimport@example.com")
    upload(client, headers, IMPORT_CSV)
    again = upload(client, headers, "name,email\nAna Again,ana@example.com\n").json()
    assert again["imported"] == 0
    assert again["issues"][0]["reason"] == "duplicate email"


def test_csv_without_name_column_rejected(client):
    headers = owner_headers(client, "noname@example.com")
    assert upload(client, headers, "email\nx@example.com\n").status_code == 422


def test_oversized_import_rejected(client):
    headers = owner_headers(client, "big@example.com")
    content = "name\n" + "x" * 1_000_001
    assert upload(client, headers, content).status_code == 413


def test_export_returns_csv_and_neutralizes_formulas(client):
    headers = owner_headers(client, "export@example.com")
    client.post("/api/v1/leads", headers=headers, json={"name": '=HYPERLINK("http://evil")', "company": "Acme"})
    response = client.get("/api/v1/leads/export", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    rows = list(csv.reader(io.StringIO(response.text)))
    assert rows[0][0] == "name"
    assert rows[1][0].startswith("'=HYPERLINK")


def test_analyst_can_read_and_export_but_not_write(client):
    owner = owner_headers(client, "rbac-owner@example.com")
    client.post("/api/v1/leads", headers=owner, json={"name": "Existing"})
    analyst = add_member(client, owner, "analyst@example.com", "analyst")

    assert client.get("/api/v1/leads", headers=analyst).status_code == 200
    assert client.get("/api/v1/leads/export", headers=analyst).status_code == 200
    assert client.post("/api/v1/leads", headers=analyst, json={"name": "Nope"}).status_code == 403
    assert upload(client, analyst, "name\nNope\n").status_code == 403
    assert client.get("/api/v1/audit-logs", headers=analyst).status_code == 403


def test_marketing_manager_cannot_import_or_write(client):
    owner = owner_headers(client, "mm-owner@example.com")
    marketing = add_member(client, owner, "marketing@example.com", "marketing_manager")
    assert upload(client, marketing, "name\nX\n").status_code == 403
    assert client.post("/api/v1/leads", headers=marketing, json={"name": "X"}).status_code == 403
    assert client.get("/api/v1/leads/export", headers=marketing).status_code == 200


def test_sales_rep_can_write_but_not_read_audit(client):
    owner = owner_headers(client, "sales-owner@example.com")
    rep = add_member(client, owner, "rep@example.com", "sales_rep")
    assert client.post("/api/v1/leads", headers=rep, json={"name": "Rep Lead"}).status_code == 201
    assert upload(client, rep, "name\nRep Import\n").status_code == 200
    assert client.get("/api/v1/audit-logs", headers=rep).status_code == 403


def test_unknown_role_has_no_permissions(client):
    owner = owner_headers(client, "ghost-owner@example.com")
    ghost = add_member(client, owner, "ghost@example.com", "contractor")
    assert client.get("/api/v1/leads", headers=ghost).status_code == 403


def test_audit_log_records_lifecycle_without_customer_values(client):
    headers = owner_headers(client, "audit@example.com")
    lead = client.post("/api/v1/leads", headers=headers, json={"name": "Secret Customer", "email": "s@example.com"}).json()
    client.patch(f"/api/v1/leads/{lead['id']}", headers=headers, json={"notes": "private note"})
    client.delete(f"/api/v1/leads/{lead['id']}", headers=headers)

    response = client.get("/api/v1/audit-logs", headers=headers)
    assert response.status_code == 200
    items = response.json()["items"]
    actions = [item["action"] for item in items]
    assert {"lead.created", "lead.updated", "lead.deleted"} <= set(actions)

    update = next(item for item in items if item["action"] == "lead.updated")
    assert update["detail"] == {"fields": ["notes"]}
    assert update["entity_id"] == lead["id"]

    raw = response.text
    assert "Secret Customer" not in raw
    assert "private note" not in raw
    assert "s@example.com" not in raw
