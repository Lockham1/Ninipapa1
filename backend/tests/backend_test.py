"""NeuroBoost backend regression tests."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://neuro-boost-hub.preview.emergentagent.com").rstrip("/")


@pytest.fixture
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def test_root(client):
    r = client.get(f"{BASE_URL}/api/")
    assert r.status_code == 200
    data = r.json()
    assert data.get("status") == "ok"


def test_dashboard_stats(client):
    r = client.get(f"{BASE_URL}/api/dashboard/stats")
    assert r.status_code == 200
    d = r.json()
    assert "module_breakdown" in d
    mb = d["module_breakdown"]
    assert isinstance(mb, list)
    assert len(mb) == 4
    modules = {m["module"] for m in mb}
    assert modules == {"memory", "attention", "problem_solving", "n_back"}
    assert "trend_14d" in d and len(d["trend_14d"]) == 14
    assert "cognitive_score" in d


def test_create_session_nback(client):
    payload = {"module": "n_back", "score": 200, "accuracy": 60, "duration_seconds": 30, "meta": {}}
    r = client.post(f"{BASE_URL}/api/sessions", json=payload)
    assert r.status_code == 200
    data = r.json()
    assert data["module"] == "n_back"
    assert data["score"] == 200
    assert data["accuracy"] == 60
    assert "id" in data


def test_task_crud(client):
    from datetime import date
    d = date.today().isoformat()
    # Create
    r = client.post(f"{BASE_URL}/api/tasks", json={"title": "TEST_task_regression", "category": "training", "scheduled_date": d})
    assert r.status_code == 200
    tid = r.json()["id"]
    # Toggle
    r = client.patch(f"{BASE_URL}/api/tasks/{tid}", json={"completed": True})
    assert r.status_code == 200
    assert r.json()["completed"] is True
    # Delete
    r = client.delete(f"{BASE_URL}/api/tasks/{tid}")
    assert r.status_code == 200


def test_goal_crud(client):
    r = client.post(f"{BASE_URL}/api/goals", json={"title": "TEST_goal", "description": "d", "milestones": ["m1", "m2"]})
    assert r.status_code == 200
    g = r.json()
    gid = g["id"]
    assert len(g["milestones"]) == 2
    # toggle milestone
    ms = g["milestones"]
    ms[0]["completed"] = True
    r = client.patch(f"{BASE_URL}/api/goals/{gid}", json={"milestones": ms})
    assert r.status_code == 200
    assert r.json()["milestones"][0]["completed"] is True
    r = client.delete(f"{BASE_URL}/api/goals/{gid}")
    assert r.status_code == 200


def test_diet_log_crud(client):
    from datetime import date
    d = date.today().isoformat()
    r = client.post(f"{BASE_URL}/api/diet/logs", json={"item": "TEST_omega3", "type": "supplement", "dosage": "1g", "logged_date": d, "notes": ""})
    assert r.status_code == 200
    lid = r.json()["id"]
    r = client.get(f"{BASE_URL}/api/diet/logs")
    assert r.status_code == 200
    assert any(x["id"] == lid for x in r.json())
    r = client.delete(f"{BASE_URL}/api/diet/logs/{lid}")
    assert r.status_code == 200
