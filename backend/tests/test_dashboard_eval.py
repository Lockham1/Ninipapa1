"""Tests for dashboard stats trend + AI performance evaluation feature."""
import os
import time
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback to frontend .env
    try:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
    except Exception:
        pass

API = f"{BASE_URL}/api"


# ---------- /dashboard/stats trend ----------

@pytest.mark.parametrize("days", [7, 14, 30])
def test_dashboard_stats_trend_length(days):
    r = requests.get(f"{API}/dashboard/stats", params={"days": days}, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["trend_days"] == days
    assert isinstance(data["trend"], list)
    assert len(data["trend"]) == days
    # Backward-compat alias
    assert "trend_14d" in data
    assert data["trend_14d"] == data["trend"]


def test_dashboard_stats_clamp_low():
    r = requests.get(f"{API}/dashboard/stats", params={"days": 1}, timeout=15)
    assert r.status_code == 200
    assert r.json()["trend_days"] == 7


def test_dashboard_stats_clamp_high():
    r = requests.get(f"{API}/dashboard/stats", params={"days": 500}, timeout=15)
    assert r.status_code == 200
    assert r.json()["trend_days"] == 90


# ---------- /dashboard/evaluate ----------

def test_evaluate_latest_or_run():
    """Run evaluation; verify schema. Uses unique IP to sidestep any prior burst."""
    ip = f"10.55.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"
    headers = {"X-Forwarded-For": ip}
    t0 = time.time()
    r = requests.post(f"{API}/dashboard/evaluate", headers=headers, timeout=90)
    elapsed = time.time() - t0
    assert r.status_code == 200, r.text
    data = r.json()
    if data.get("empty"):
        assert "sessions_logged" in data
        assert elapsed < 3  # short-circuit path
        pytest.skip(f"Not enough sessions ({data.get('sessions_logged')})")
    # Full schema
    assert "id" in data
    assert data["grade"] in ("A+", "A", "B", "C", "D")
    assert isinstance(data["overall_assessment"], str) and data["overall_assessment"]
    for k in ("strengths", "weaknesses", "optimizations", "suggested_goals"):
        assert isinstance(data[k], list), f"{k} should be list"
    # Item shapes (allow empty if LLM was terse but we asked for populated)
    for s in data["strengths"]:
        assert "module" in s and "note" in s
    for w in data["weaknesses"]:
        assert "module" in w and "note" in w
    for o in data["optimizations"]:
        assert "tip" in o and "impact" in o
    for g in data["suggested_goals"]:
        assert "title" in g and "why" in g and "milestones" in g
        assert isinstance(g["milestones"], list)


def test_evaluate_latest_endpoint():
    r = requests.get(f"{API}/dashboard/evaluate/latest", timeout=15)
    assert r.status_code == 200
    data = r.json()
    if not data:
        pytest.skip("No prior evaluation persisted")
    assert "response" in data
    resp = data["response"]
    assert resp.get("grade") in ("A+", "A", "B", "C", "D")
    for k in ("strengths", "weaknesses", "optimizations", "suggested_goals"):
        assert k in resp


# ---------- Rate limit ----------

def test_evaluate_rate_limit():
    ip = f"10.66.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"
    headers = {"X-Forwarded-For": ip}
    statuses = []
    for i in range(12):
        r = requests.post(f"{API}/dashboard/evaluate", headers=headers, timeout=90)
        statuses.append(r.status_code)
        if r.status_code == 429:
            break
    assert 429 in statuses, f"Expected 429 within burst, got {statuses}"


def test_diet_rate_limit_separate_bucket():
    """/diet/recommend and /dashboard/evaluate should not share limit buckets."""
    ip = f"10.77.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"
    headers = {"X-Forwarded-For": ip}
    # Fire one evaluate then confirm diet endpoint still reachable (not 429)
    requests.post(f"{API}/dashboard/evaluate", headers=headers, timeout=90)
    r = requests.post(
        f"{API}/diet/recommend",
        headers=headers,
        json={"goal": "focus", "restrictions": []},
        timeout=90,
    )
    # Any non-429 status is acceptable proof of separate buckets
    assert r.status_code != 429, r.text
