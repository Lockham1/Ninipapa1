"""Iteration 14: dual_n_back module regression tests."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://neuro-boost-hub.preview.emergentagent.com").rstrip("/")


@pytest.fixture
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def test_create_dual_n_back_session(client):
    payload = {
        "module": "dual_n_back",
        "score": 540,
        "accuracy": 78,
        "duration_seconds": 55,
        "meta": {
            "n": 2, "trials": 22,
            "position": {"hits": 5, "misses": 1, "falseAlarms": 0, "correctRejections": 14, "accuracy": 95},
            "sound": {"hits": 4, "misses": 2, "falseAlarms": 1, "correctRejections": 13, "accuracy": 85},
        },
    }
    r = client.post(f"{BASE_URL}/api/sessions", json=payload)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["module"] == "dual_n_back"
    assert data["score"] == 540
    assert data["accuracy"] == 78
    sid = data["id"]

    # GET back by module filter
    r2 = client.get(f"{BASE_URL}/api/sessions?module=dual_n_back&limit=10")
    assert r2.status_code == 200
    sessions = r2.json()
    found = next((s for s in sessions if s["id"] == sid), None)
    assert found is not None
    assert found["meta"]["n"] == 2
    assert found["meta"]["position"]["hits"] == 5
    assert found["meta"]["sound"]["hits"] == 4


def test_invalid_module_still_422(client):
    payload = {"module": "bogus_module", "score": 100, "accuracy": 50, "duration_seconds": 10, "meta": {}}
    r = client.post(f"{BASE_URL}/api/sessions", json=payload)
    assert r.status_code == 422


def test_dashboard_stats_includes_dual_n_back(client):
    # Ensure at least one session exists first
    client.post(f"{BASE_URL}/api/sessions", json={
        "module": "dual_n_back", "score": 300, "accuracy": 70, "duration_seconds": 40,
        "meta": {"n": 2, "trials": 22},
    })
    r = client.get(f"{BASE_URL}/api/dashboard/stats")
    assert r.status_code == 200
    d = r.json()
    mb = d["module_breakdown"]
    assert len(mb) == 5
    modules = {m["module"] for m in mb}
    assert "dual_n_back" in modules
    assert modules == {"memory", "attention", "problem_solving", "n_back", "dual_n_back"}
    # cognitive_score must be present and numeric
    assert isinstance(d.get("cognitive_score"), (int, float))


def test_existing_modules_still_work(client):
    for module in ("memory", "attention", "problem_solving", "n_back"):
        r = client.post(f"{BASE_URL}/api/sessions", json={
            "module": module, "score": 150, "accuracy": 60, "duration_seconds": 30, "meta": {}
        })
        assert r.status_code == 200, f"{module}: {r.text}"
        assert r.json()["module"] == module
