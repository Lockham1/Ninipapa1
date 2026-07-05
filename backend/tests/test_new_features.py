"""Iteration 16 — Adaptive difficulty + Impact panel schema tests."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://neuro-boost-hub.preview.emergentagent.com").rstrip("/")


@pytest.fixture
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# --- Adaptive difficulty endpoint ---

def test_adaptive_nback(client):
    r = client.get(f"{BASE_URL}/api/training/adaptive/n_back")
    assert r.status_code == 200
    d = r.json()
    assert "suggested_n" in d and isinstance(d["suggested_n"], int)
    assert 1 <= d["suggested_n"] <= 4
    assert "reason" in d and isinstance(d["reason"], str) and len(d["reason"]) > 0
    assert "based_on_sessions" in d and isinstance(d["based_on_sessions"], int)
    if d["based_on_sessions"] >= 2:
        assert "recent_avg_accuracy" in d
        assert isinstance(d["recent_avg_accuracy"], (int, float))


def test_adaptive_dual_nback(client):
    r = client.get(f"{BASE_URL}/api/training/adaptive/dual_n_back")
    assert r.status_code == 200
    d = r.json()
    assert 1 <= d["suggested_n"] <= 4
    assert "reason" in d


def test_adaptive_invalid_module(client):
    r = client.get(f"{BASE_URL}/api/training/adaptive/memory")
    assert r.status_code == 400


# --- Dashboard stats: impact object ---

def test_dashboard_stats_impact_shape(client):
    r = client.get(f"{BASE_URL}/api/dashboard/stats")
    assert r.status_code == 200
    d = r.json()
    assert "impact" in d
    impact = d["impact"]
    for key in ("reaction_delta_ms", "best_improving_module", "best_improving_delta_pct",
                "this_week_sessions", "last_week_sessions"):
        assert key in impact, f"Missing impact key: {key}"
    assert isinstance(impact["this_week_sessions"], int)
    assert isinstance(impact["last_week_sessions"], int)
    # nullable fields — either None or correct primitive type
    if impact["reaction_delta_ms"] is not None:
        assert isinstance(impact["reaction_delta_ms"], (int, float))
    if impact["best_improving_module"] is not None:
        assert isinstance(impact["best_improving_module"], str)
    if impact["best_improving_delta_pct"] is not None:
        assert isinstance(impact["best_improving_delta_pct"], (int, float))
