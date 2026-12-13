from app.models import Invitation, LeadActivity, utcnow
from tests.helpers import invite_member, owner_headers, register


def members_by_email(client, headers):
    return {m["email"]: m for m in client.get("/api/v1/members", headers=headers).json()["items"]}


def test_invite_then_accept_grants_role(client):
    owner = owner_headers(client, "inv-owner@example.com")
    invite = client.post("/api/v1/invitations", headers=owner, json={"email": "Newbie@Example.com", "role": "sales_rep"})
    assert invite.status_code == 201
    token = invite.json()["token"]
    assert invite.json()["email"] == "newbie@example.com"

    pending = client.get("/api/v1/invitations", headers=owner).json()
    assert len(pending) == 1 and "token" not in pending[0]

    newbie = register(client, "newbie@example.com", org="Newbie Co")
    accepted = client.post("/api/v1/invitations/accept", headers=newbie, json={"token": token})
    assert accepted.status_code == 200 and accepted.json()["role"] == "sales_rep"

    member = {**newbie, "X-Organization-Id": owner["X-Organization-Id"]}
    assert client.post("/api/v1/leads", headers=member, json={"name": "From rep"}).status_code == 201
    assert client.get("/api/v1/invitations", headers=owner).json() == []
    # Invitations are single use.
    assert client.post("/api/v1/invitations/accept", headers=newbie, json={"token": token}).status_code == 404


def test_raw_token_is_not_stored(client):
    owner = owner_headers(client, "hash-owner@example.com")
    token = client.post("/api/v1/invitations", headers=owner, json={"email": "h@example.com", "role": "analyst"}).json()["token"]
    db = client.testing_session()
    stored = db.query(Invitation).first()
    assert stored.token_hash != token and token not in stored.token_hash
    db.close()


def test_invitation_bound_to_invited_email(client):
    owner = owner_headers(client, "bind-owner@example.com")
    token = client.post("/api/v1/invitations", headers=owner, json={"email": "target@example.com", "role": "analyst"}).json()["token"]
    intruder = register(client, "intruder@example.com", org="Intruder Co")
    assert client.post("/api/v1/invitations/accept", headers=intruder, json={"token": token}).status_code == 403
    target = register(client, "target@example.com", org="Target Co")
    assert client.post("/api/v1/invitations/accept", headers=target, json={"token": token}).status_code == 200


def test_invalid_revoked_and_expired_invitations_rejected(client):
    owner = owner_headers(client, "expiry-owner@example.com")
    user = register(client, "expiry-user@example.com", org="Other")

    revoked = client.post("/api/v1/invitations", headers=owner, json={"email": "expiry-user@example.com", "role": "analyst"}).json()
    assert client.delete(f"/api/v1/invitations/{revoked['id']}", headers=owner).status_code == 204
    assert client.post("/api/v1/invitations/accept", headers=user, json={"token": revoked["token"]}).status_code == 404

    expired_user = register(client, "expired@example.com", org="Other2")
    expired = client.post("/api/v1/invitations", headers=owner, json={"email": "expired@example.com", "role": "analyst"}).json()
    db = client.testing_session()
    invitation = db.query(Invitation).filter(Invitation.email == "expired@example.com").first()
    invitation.expires_at = utcnow().replace(year=2020)
    db.commit()
    db.close()
    assert client.post("/api/v1/invitations/accept", headers=expired_user, json={"token": expired["token"]}).status_code == 404

    assert client.post("/api/v1/invitations/accept", headers=user, json={"token": "not-a-real-token-value-here"}).status_code == 404


def test_invitation_role_rules(client):
    owner = owner_headers(client, "rules-owner@example.com")
    admin = invite_member(client, owner, "admin@example.com", "admin")
    rep = invite_member(client, owner, "rep@example.com", "sales_rep")

    assert client.post("/api/v1/invitations", headers=admin, json={"email": "x1@example.com", "role": "sales_rep"}).status_code == 201
    assert client.post("/api/v1/invitations", headers=admin, json={"email": "x2@example.com", "role": "owner"}).status_code == 403
    assert client.post("/api/v1/invitations", headers=rep, json={"email": "x3@example.com", "role": "analyst"}).status_code == 403
    assert client.post("/api/v1/invitations", headers=owner, json={"email": "x4@example.com", "role": "owner"}).status_code == 201
    assert client.post("/api/v1/invitations", headers=owner, json={"email": "x5@example.com", "role": "ghost"}).status_code == 422
    assert client.post("/api/v1/invitations", headers=owner, json={"email": "x1@example.com", "role": "analyst"}).status_code == 409
    assert client.post("/api/v1/invitations", headers=owner, json={"email": "admin@example.com", "role": "analyst"}).status_code == 409


def test_member_management_rules(client):
    owner = owner_headers(client, "mgmt-owner@example.com")
    admin = invite_member(client, owner, "mgmt-admin@example.com", "admin")
    rep = invite_member(client, owner, "mgmt-rep@example.com", "sales_rep")

    members = members_by_email(client, owner)
    assert len(members) == 3
    owner_membership = members["mgmt-owner@example.com"]["membership_id"]
    rep_membership = members["mgmt-rep@example.com"]["membership_id"]

    # Admin cannot promote to owner or touch the owner.
    assert client.patch(f"/api/v1/members/{rep_membership}", headers=admin, json={"role": "owner"}).status_code == 403
    assert client.patch(f"/api/v1/members/{owner_membership}", headers=admin, json={"role": "admin"}).status_code == 403

    # Owner promotes the rep.
    assert client.patch(f"/api/v1/members/{rep_membership}", headers=owner, json={"role": "admin"}).json()["role"] == "admin"

    # The only owner cannot demote or remove themselves.
    assert client.patch(f"/api/v1/members/{owner_membership}", headers=owner, json={"role": "admin"}).status_code == 409
    assert client.delete(f"/api/v1/members/{owner_membership}", headers=owner).status_code == 409

    # Removing a member revokes their access immediately.
    assert client.delete(f"/api/v1/members/{rep_membership}", headers=owner).status_code == 204
    assert client.get("/api/v1/leads", headers=rep).status_code == 404


def test_pipeline_groups_leads_by_stage_and_isolates_tenants(client):
    owner = owner_headers(client, "pipe-owner@example.com")
    other = owner_headers(client, "pipe-other@example.com")
    client.post("/api/v1/leads", headers=owner, json={"name": "A", "purchase_intent": 95})
    client.post("/api/v1/leads", headers=owner, json={"name": "B", "stage": "qualified"})
    client.post("/api/v1/leads", headers=owner, json={"name": "C", "stage": "qualified"})

    pipeline = client.get("/api/v1/pipeline", headers=owner).json()
    assert [s["stage"] for s in pipeline["stages"]] == ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"]
    counts = {s["stage"]: s["count"] for s in pipeline["stages"]}
    assert counts["new"] == 1 and counts["qualified"] == 2 and pipeline["total"] == 3
    new_stage = next(s for s in pipeline["stages"] if s["stage"] == "new")
    assert new_stage["leads"][0]["name"] == "A"

    assert client.get("/api/v1/pipeline", headers=other).json()["total"] == 0


def test_stage_changes_and_notes_form_timeline(client):
    headers = owner_headers(client, "timeline@example.com")
    lead = client.post("/api/v1/leads", headers=headers, json={"name": "Timeline Lead"}).json()
    lead_id = lead["id"]

    activities = client.get(f"/api/v1/leads/{lead_id}/activities", headers=headers).json()
    assert activities["total"] == 1 and activities["items"][0]["type"] == "created"

    client.patch(f"/api/v1/leads/{lead_id}", headers=headers, json={"stage": "contacted"})
    client.patch(f"/api/v1/leads/{lead_id}", headers=headers, json={"company": "Acme"})  # no stage change, no entry
    stage_entry = [
        a for a in client.get(f"/api/v1/leads/{lead_id}/activities", headers=headers).json()["items"]
        if a["type"] == "stage_changed"
    ][0]
    assert stage_entry["from_stage"] == "new" and stage_entry["to_stage"] == "contacted"

    note = client.post(f"/api/v1/leads/{lead_id}/activities", headers=headers, json={"body": "Called, interested"})
    assert note.status_code == 201 and note.json()["type"] == "note"

    timeline = client.get(f"/api/v1/leads/{lead_id}/activities", headers=headers).json()
    assert timeline["total"] == 3
    assert {a["type"] for a in timeline["items"]} == {"created", "stage_changed", "note"}


def test_deleting_lead_removes_its_timeline(client):
    headers = owner_headers(client, "cascade@example.com")
    lead_id = client.post("/api/v1/leads", headers=headers, json={"name": "Gone"}).json()["id"]
    client.post(f"/api/v1/leads/{lead_id}/activities", headers=headers, json={"body": "note"})
    assert client.delete(f"/api/v1/leads/{lead_id}", headers=headers).status_code == 204
    db = client.testing_session()
    assert db.query(LeadActivity).filter(LeadActivity.lead_id == lead_id).count() == 0
    db.close()


def test_analyst_cannot_add_notes_but_can_read_timeline(client):
    owner = owner_headers(client, "notes-owner@example.com")
    analyst = invite_member(client, owner, "notes-analyst@example.com", "analyst")
    lead_id = client.post("/api/v1/leads", headers=owner, json={"name": "Shared"}).json()["id"]
    assert client.post(f"/api/v1/leads/{lead_id}/activities", headers=analyst, json={"body": "x"}).status_code == 403
    assert client.get(f"/api/v1/leads/{lead_id}/activities", headers=analyst).status_code == 200
