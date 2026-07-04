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



def test_task_update_invalid_category(client):
    """LOW FIX: TaskUpdate.category should reject unknown values with 422."""
    from datetime import date
    d = date.today().isoformat()
    r = client.post(f"{BASE_URL}/api/tasks", json={"title": "TEST_cat", "category": "training", "scheduled_date": d})
    assert r.status_code == 200
    tid = r.json()["id"]
    try:
        r = client.patch(f"{BASE_URL}/api/tasks/{tid}", json={"category": "invalid_cat"})
        assert r.status_code == 422, f"Expected 422 for invalid category, got {r.status_code}: {r.text}"
        # valid patch should work
        r2 = client.patch(f"{BASE_URL}/api/tasks/{tid}", json={"category": "diet"})
        assert r2.status_code == 200
        assert r2.json()["category"] == "diet"
    finally:
        client.delete(f"{BASE_URL}/api/tasks/{tid}")


def test_nback_session_meta_persisted(client):
    """N-back: verify session created with meta (hits/misses/falseAlarms/correctRejections) is retrievable."""
    payload = {
        "module": "n_back",
        "score": 500,
        "accuracy": 82,
        "duration_seconds": 45,
        "meta": {"n": 2, "trials": 24, "hits": 6, "misses": 1, "falseAlarms": 3, "correctRejections": 12},
    }
    r = client.post(f"{BASE_URL}/api/sessions", json=payload)
    assert r.status_code == 200
    sid = r.json()["id"]
    # Get latest n_back sessions
    r = client.get(f"{BASE_URL}/api/sessions?module=n_back&limit=5")
    assert r.status_code == 200
    sessions = r.json()
    found = next((s for s in sessions if s["id"] == sid), None)
    assert found is not None
    m = found["meta"]
    total = m["hits"] + m["misses"] + m["falseAlarms"] + m["correctRejections"]
    expected = m["trials"] - m["n"]
    assert total == expected, f"Meta counts {total} != trials-n {expected}"


def test_diet_recommend_llm(client):
    """Diet AI recommendation via Claude Sonnet 4.5 (LLM credits recharged)."""
    payload = {
        "age": 30, "gender": "female",
        "goals": ["focus", "memory"],
        "dietary_restrictions": [], "current_supplements": [],
        "sleep_hours": 7, "activity_level": "moderate",
    }
    r = client.post(f"{BASE_URL}/api/diet/recommend", json=payload, timeout=90)
    assert r.status_code == 200, f"got {r.status_code}: {r.text[:400]}"
    data = r.json()
    for k in ("summary", "foods", "supplements", "lifestyle_tips", "warnings"):
        assert k in data, f"missing {k} in {list(data.keys())}"
    assert isinstance(data["foods"], list) and len(data["foods"]) > 0
    assert isinstance(data["supplements"], list)
    assert isinstance(data["lifestyle_tips"], list)
    assert isinstance(data["warnings"], list)
    # latest
    r2 = client.get(f"{BASE_URL}/api/diet/recommend/latest")
    assert r2.status_code == 200
    latest = r2.json()
    assert latest is not None
    assert "response" in latest and "summary" in latest["response"]


def test_cors_headers_no_credentials(client):
    """CORS regression: allow_credentials should be false (or absent)."""
    r = client.get(f"{BASE_URL}/api/", headers={"Origin": "https://example.com"})
    assert r.status_code == 200
    # allow-credentials header should not be 'true'
    ac = r.headers.get("access-control-allow-credentials", "")
    assert ac.lower() != "true", f"Expected allow_credentials=False, got header: {ac}"
