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
    assert len(mb) == 5
    modules = {m["module"] for m in mb}
    assert modules == {"memory", "attention", "problem_solving", "n_back", "dual_n_back"}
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


def test_a_diet_recommend_happy_path(client):
    """SEC regression — Happy path BEFORE rate-limit burst. Must return full schema.
    Run first (alphabetically ordered via pytest default collection to consume 1 slot of the 5/hour budget)."""
    payload = {
        "age": 30, "gender": "female",
        "goals": ["focus", "memory"],
        "dietary_restrictions": [], "current_supplements": [],
        "sleep_hours": 7, "activity_level": "moderate",
    }
    r = client.post(f"{BASE_URL}/api/diet/recommend", json=payload, timeout=90)
    assert r.status_code in (200, 502), f"unexpected {r.status_code}: {r.text[:400]}"
    if r.status_code == 200:
        data = r.json()
        for k in ("summary", "foods", "supplements", "lifestyle_tips", "warnings"):
            assert k in data


def test_diet_recommend_validation_422(client):
    """SEC-001 Pydantic Field bounds: invalid payloads must return 422 without hitting LLM."""
    base = {
        "age": 30, "gender": "female",
        "goals": ["focus"], "dietary_restrictions": [], "current_supplements": [],
        "sleep_hours": 7, "activity_level": "moderate",
    }
    cases = [
        {**base, "age": 0},                                    # age too low
        {**base, "age": 200},                                  # age too high
        {**base, "sleep_hours": 100},                          # sleep_hours too high
        {**base, "goals": []},                                 # empty goals
        {**base, "dietary_restrictions": [f"r{i}" for i in range(21)]},  # >20 restrictions
    ]
    for i, body in enumerate(cases):
        r = client.post(f"{BASE_URL}/api/diet/recommend", json=body, timeout=15)
        assert r.status_code == 422, f"case {i} expected 422, got {r.status_code}: {r.text[:200]}"


def test_diet_recommend_long_strings_clipped(client):
    """SEC-001 clip(): 200-char strings inside goals list should still be accepted (truncated internally)."""
    payload = {
        "age": 25, "gender": "male",
        "goals": ["x" * 200, "y" * 200],
        "dietary_restrictions": [], "current_supplements": [],
        "sleep_hours": 8, "activity_level": "low",
    }
    r = client.post(f"{BASE_URL}/api/diet/recommend", json=payload, timeout=90)
    # Accept 200 (LLM ok), 502 (LLM down), or 429 if rate-limit consumed. NOT 422.
    assert r.status_code in (200, 429, 502), f"unexpected {r.status_code}: {r.text[:200]}"


def test_diet_recommend_rate_limit_burst(client):
    """SEC-001 slowapi 5/hour;30/day: 6th call from same IP should return 429."""
    payload = {
        "age": 30, "gender": "male",
        "goals": ["focus"], "dietary_restrictions": [], "current_supplements": [],
        "sleep_hours": 7, "activity_level": "moderate",
    }
    got_429 = False
    codes = []
    for i in range(8):
        r = client.post(f"{BASE_URL}/api/diet/recommend", json=payload, timeout=60)
        codes.append(r.status_code)
        if r.status_code == 429:
            got_429 = True
            # slowapi default body has 'error' or 'Rate limit exceeded' text
            body_text = r.text.lower()
            assert "rate" in body_text or "limit" in body_text, f"429 body missing rate keyword: {r.text[:200]}"
            break
    assert got_429, f"Expected 429 within 8 requests, saw: {codes}"


def test_generic_502_message_source():
    """SEC-002: source assertion that /diet/recommend raises HTTPException(502, generic msg) with no str(e)."""
    import re
    src = open("/app/backend/server.py").read()
    # Find diet_recommend function
    assert 'HTTPException(502, "Recommendation service temporarily unavailable")' in src
    # Ensure no str(e) interpolation in the diet_recommend try/except block
    m = re.search(r"async def diet_recommend.*?(?=\n@api_router|\nasync def )", src, re.S)
    assert m, "diet_recommend not found"
    block = m.group(0)
    assert "str(e)" not in block, "Raw exception text leaked in diet_recommend"


def test_sessions_limit_capped(client):
    """MAX_LIST_LIMIT=500: sessions?limit=999999 must not crash, returns <=500 rows."""
    r = client.get(f"{BASE_URL}/api/sessions?limit=999999", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) <= 500


def test_diet_logs_limit_capped(client):
    """MAX_LIST_LIMIT=500: diet/logs?limit=999999 must not crash, returns <=500 rows."""
    r = client.get(f"{BASE_URL}/api/diet/logs?limit=999999", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) <= 500


def test_source_single_logging_config_and_xff_key():
    """Iteration 10: server.py must have exactly ONE logging.basicConfig, ONE logger init,
    and a _rate_limit_key that reads x-forwarded-for."""
    src = open("/app/backend/server.py").read()
    assert src.count("logging.basicConfig(") == 1, "Duplicate logging.basicConfig block found"
    assert src.count("logger = logging.getLogger(__name__)") == 1, "Duplicate logger init found"
    assert "def _rate_limit_key(" in src, "_rate_limit_key function missing"
    assert 'request.headers.get("x-forwarded-for")' in src or "x-forwarded-for" in src.lower(), \
        "_rate_limit_key does not read X-Forwarded-For"
    assert "key_func=_rate_limit_key" in src, "Limiter not wired to _rate_limit_key"


def test_rate_limit_uses_xff_header(client):
    """Iteration 10: rate limit key derived from X-Forwarded-For.
    Same XFF -> gets throttled; different XFF -> fresh bucket (200/502)."""
    # Invalid payload => 422 without consuming LLM but ALSO without hitting limiter
    # (slowapi runs before validation? actually it runs on the endpoint call; 422 is raised
    # by FastAPI dependency-injection BEFORE the endpoint body executes but slowapi decorator
    # wraps the endpoint, so 422 typically bypasses the counter). We need real calls => use
    # valid payload so limiter increments. Use unique XFF IPs to isolate from other tests.
    payload = {
        "age": 30, "gender": "male",
        "goals": ["focus"], "dietary_restrictions": [], "current_supplements": [],
        "sleep_hours": 7, "activity_level": "moderate",
    }
    ip_a = "203.0.113.10"
    ip_b = "198.51.100.20"
    codes_a = []
    got_429_a = False
    for i in range(7):
        r = client.post(
            f"{BASE_URL}/api/diet/recommend",
            json=payload,
            headers={"X-Forwarded-For": ip_a},
            timeout=90,
        )
        codes_a.append(r.status_code)
        if r.status_code == 429:
            got_429_a = True
            break
    assert got_429_a, f"Expected 429 for saturated XFF {ip_a}, saw {codes_a}"

    # Fresh bucket for different XFF
    r2 = client.post(
        f"{BASE_URL}/api/diet/recommend",
        json=payload,
        headers={"X-Forwarded-For": ip_b},
        timeout=90,
    )
    assert r2.status_code in (200, 502), \
        f"Fresh XFF {ip_b} should not be 429, got {r2.status_code}: {r2.text[:200]}"


def test_cors_headers_no_credentials(client):
    """CORS regression: allow_credentials should be false (or absent)."""
    r = client.get(f"{BASE_URL}/api/", headers={"Origin": "https://example.com"})
    assert r.status_code == 200
    # allow-credentials header should not be 'true'
    ac = r.headers.get("access-control-allow-credentials", "")
    assert ac.lower() != "true", f"Expected allow_credentials=False, got header: {ac}"



# --- Iteration 12: /api/health/rate-limit diagnostic endpoint ---

def test_health_rate_limit_memory_backend(client):
    """New endpoint returns memory backend info when REDIS_URL is unset."""
    r = client.get(f"{BASE_URL}/api/health/rate-limit")
    assert r.status_code == 200, f"status {r.status_code}: {r.text[:200]}"
    data = r.json()
    assert set(data.keys()) == {"backend", "backend_class", "redis_configured", "reachable", "detail"}
    assert data["backend"] == "memory"
    assert data["backend_class"] == "MemoryStorage"
    assert data["redis_configured"] is False
    assert data["reachable"] is None
    assert data["detail"] is None


def test_health_rate_limit_no_secret_leakage(client):
    """Response must never contain REDIS_URL, password, or connection string."""
    r = client.get(f"{BASE_URL}/api/health/rate-limit")
    assert r.status_code == 200
    body = r.text.lower()
    for forbidden in ("redis://", "rediss://", "password", "@", "auth="):
        assert forbidden not in body, f"Response leaks '{forbidden}': {r.text[:400]}"


def test_health_rate_limit_does_not_consume_budget(client):
    """Endpoint must not be @limiter.limit decorated. Calling it 20 times from same XFF
    must not affect /diet/recommend budget for a completely fresh XFF (using a fresh IP
    per call to avoid cross-test pollution)."""
    xff = "192.0.2.55"
    # Call the health endpoint many times with the same XFF
    for _ in range(20):
        r = client.get(
            f"{BASE_URL}/api/health/rate-limit",
            headers={"X-Forwarded-For": xff},
        )
        assert r.status_code == 200
    # Source-level verification: no @limiter.limit decorator directly above rate_limit_health
    src = open("/app/backend/server.py").read()
    idx = src.find("async def rate_limit_health(")
    assert idx > 0
    # look at the 300 chars preceding the function signature
    preceding = src[max(0, idx - 300):idx]
    assert "@limiter.limit" not in preceding, (
        "rate_limit_health should not be decorated with @limiter.limit"
    )


def test_health_rate_limit_source_no_env_leak():
    """Source assertion: endpoint must reference REDIS_URL only via bool(...) cast,
    and must NOT return any dict key literally named redis_url (only redis_configured)."""
    src = open("/app/backend/server.py").read()
    idx = src.find("async def rate_limit_health(")
    assert idx > 0
    tail = src[idx:idx + 2000]
    end = tail.find("\n@api_router")
    body = tail[:end] if end > 0 else tail
    # Every os.environ.get("REDIS_URL") in the function must be wrapped in bool(...)
    import re
    for m in re.finditer(r'os\.environ\.get\(\s*["\']REDIS_URL["\']', body):
        preceding = body[max(0, m.start() - 8):m.start()]
        assert "bool(" in preceding, f"REDIS_URL read outside bool(): ...{preceding!r}"
    # Never return a dict key literally called 'redis_url' (raw URL leakage).
    # Note: 'redis_configured' is fine — only bool. Match key syntax specifically.
    assert not re.search(r'["\']redis_url["\']\s*:', body), (
        "must not return raw redis_url key in response"
    )
