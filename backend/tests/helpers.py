PASSWORD = "correct-horse-battery"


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


def invite_member(client, owner, email, role):
    """Invite through the real API, then accept as the invitee. Returns the invitee's headers in the owner's org."""
    response = client.post("/api/v1/invitations", headers=owner, json={"email": email, "role": role})
    assert response.status_code == 201, response.text
    token = response.json()["token"]
    auth = register(client, email, org="Elsewhere")
    accepted = client.post("/api/v1/invitations/accept", headers=auth, json={"token": token})
    assert accepted.status_code == 200, accepted.text
    return {**auth, "X-Organization-Id": owner["X-Organization-Id"]}
