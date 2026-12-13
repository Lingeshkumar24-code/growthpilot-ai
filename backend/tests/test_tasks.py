import datetime as dt

from app.models import utcnow
from tests.helpers import invite_member, owner_headers, register


def user_id(client, headers):
    return client.get("/api/v1/auth/me", headers=headers).json()["id"]


def iso(delta: dt.timedelta) -> str:
    return (utcnow() + delta).isoformat()


def test_create_task_with_lead_and_assignee(client):
    owner = owner_headers(client, "task-owner@example.com")
    rep = invite_member(client, owner, "task-rep@example.com", "sales_rep")
    lead_id = client.post("/api/v1/leads", headers=owner, json={"name": "Lead"}).json()["id"]
    rep_id = user_id(client, rep)

    response = client.post(
        "/api/v1/tasks",
        headers=owner,
        json={"title": "Call back", "due_at": iso(dt.timedelta(days=2)), "assignee_id": rep_id, "lead_id": lead_id},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "open" and body["assignee_id"] == rep_id and body["lead_id"] == lead_id


def test_assignee_and_lead_must_belong_to_org(client):
    owner = owner_headers(client, "refs-owner@example.com")
    outsider = owner_headers(client, "refs-outsider@example.com")
    outsider_lead = client.post("/api/v1/leads", headers=outsider, json={"name": "Theirs"}).json()["id"]
    outsider_id = user_id(client, outsider)

    assert client.post("/api/v1/tasks", headers=owner, json={"title": "x", "assignee_id": outsider_id}).status_code == 422
    assert client.post("/api/v1/tasks", headers=owner, json={"title": "x", "lead_id": outsider_lead}).status_code == 422


def test_complete_and_reopen(client):
    owner = owner_headers(client, "complete-owner@example.com")
    task_id = client.post("/api/v1/tasks", headers=owner, json={"title": "Send proposal"}).json()["id"]

    done = client.patch(f"/api/v1/tasks/{task_id}", headers=owner, json={"completed": True}).json()
    assert done["status"] == "completed" and done["completed_at"] is not None

    reopened = client.patch(f"/api/v1/tasks/{task_id}", headers=owner, json={"completed": False}).json()
    assert reopened["status"] == "open" and reopened["completed_at"] is None


def test_overdue_status_and_filters(client):
    owner = owner_headers(client, "filter-owner@example.com")
    client.post("/api/v1/tasks", headers=owner, json={"title": "Late", "due_at": "2020-01-01T00:00:00Z"})
    client.post("/api/v1/tasks", headers=owner, json={"title": "Later", "due_at": iso(dt.timedelta(days=5))})
    done_id = client.post("/api/v1/tasks", headers=owner, json={"title": "Done"}).json()["id"]
    client.patch(f"/api/v1/tasks/{done_id}", headers=owner, json={"completed": True})

    overdue = client.get("/api/v1/tasks?status=overdue", headers=owner).json()
    assert [t["title"] for t in overdue["items"]] == ["Late"]

    open_tasks = client.get("/api/v1/tasks?status=open", headers=owner).json()
    assert open_tasks["total"] == 2  # overdue and upcoming, not completed

    completed = client.get("/api/v1/tasks?status=completed", headers=owner).json()
    assert [t["title"] for t in completed["items"]] == ["Done"]


def test_reminders_cover_overdue_and_due_soon_for_current_user_only(client):
    owner = owner_headers(client, "remind-owner@example.com")
    rep = invite_member(client, owner, "remind-rep@example.com", "sales_rep")
    rep_id = user_id(client, rep)
    owner_id = user_id(client, owner)

    client.post("/api/v1/tasks", headers=owner, json={"title": "Mine late", "due_at": "2020-01-01T00:00:00Z", "assignee_id": owner_id})
    client.post("/api/v1/tasks", headers=owner, json={"title": "Mine soon", "due_at": iso(dt.timedelta(hours=1)), "assignee_id": owner_id})
    client.post("/api/v1/tasks", headers=owner, json={"title": "Mine far", "due_at": iso(dt.timedelta(hours=72)), "assignee_id": owner_id})
    client.post("/api/v1/tasks", headers=owner, json={"title": "Rep soon", "due_at": iso(dt.timedelta(hours=1)), "assignee_id": rep_id})

    reminders = client.get("/api/v1/tasks/reminders", headers=owner).json()
    assert [t["title"] for t in reminders["overdue"]] == ["Mine late"]
    assert [t["title"] for t in reminders["due_soon"]] == ["Mine soon"]

    wide = client.get("/api/v1/tasks/reminders?window_hours=168", headers=owner).json()
    assert [t["title"] for t in wide["due_soon"]] == ["Mine soon", "Mine far"]


def test_analyst_reads_but_cannot_create_or_edit(client):
    owner = owner_headers(client, "task-perm-owner@example.com")
    analyst = invite_member(client, owner, "task-analyst@example.com", "analyst")
    task_id = client.post("/api/v1/tasks", headers=owner, json={"title": "Team task"}).json()["id"]

    assert client.get("/api/v1/tasks", headers=analyst).status_code == 200
    assert client.post("/api/v1/tasks", headers=analyst, json={"title": "x"}).status_code == 403
    assert client.patch(f"/api/v1/tasks/{task_id}", headers=analyst, json={"completed": True}).status_code == 403


def test_tasks_are_tenant_isolated(client):
    owner = owner_headers(client, "iso-task-owner@example.com")
    other = owner_headers(client, "iso-task-other@example.com")
    task_id = client.post("/api/v1/tasks", headers=owner, json={"title": "Private"}).json()["id"]

    assert client.patch(f"/api/v1/tasks/{task_id}", headers=other, json={"completed": True}).status_code == 404
    assert client.delete(f"/api/v1/tasks/{task_id}", headers=other).status_code == 404
    assert client.get("/api/v1/tasks", headers=other).json()["total"] == 0


def test_deleting_lead_unlinks_its_tasks(client):
    owner = owner_headers(client, "unlink-owner@example.com")
    lead_id = client.post("/api/v1/leads", headers=owner, json={"name": "Temp"}).json()["id"]
    task_id = client.post("/api/v1/tasks", headers=owner, json={"title": "Follow up", "lead_id": lead_id}).json()["id"]
    client.delete(f"/api/v1/leads/{lead_id}", headers=owner)

    task = client.get("/api/v1/tasks", headers=owner).json()["items"][0]
    assert task["id"] == task_id and task["lead_id"] is None


def test_task_audit_excludes_title(client):
    owner = owner_headers(client, "task-audit-owner@example.com")
    task_id = client.post("/api/v1/tasks", headers=owner, json={"title": "Secret negotiation plan"}).json()["id"]
    client.patch(f"/api/v1/tasks/{task_id}", headers=owner, json={"title": "Another secret"})

    logs = client.get("/api/v1/audit-logs", headers=owner).text
    assert "task.created" in logs and "task.updated" in logs
    assert "Secret negotiation plan" not in logs and "Another secret" not in logs
