"""Backend tests for hybrid auth (guest DEMO_USER + Bearer/cookie authed)."""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://neuro-boost-hub.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def test_session():
    """Inject a user + session into MongoDB via mongosh and yield the token."""
    import subprocess
    ts = int(time.time() * 1000)
    user_id = f"test-user-auth-{ts}"
    token = f"test_session_auth_{ts}"
    email = f"test.user.auth.{ts}@example.com"
    js = f"""
use('test_database');
db.users.insertOne({{
  user_id: '{user_id}',
  email: '{email}',
  name: 'Test Auth User',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date().toISOString()
}});
db.user_sessions.insertOne({{
  user_id: '{user_id}',
  session_token: '{token}',
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
}});
"""
    subprocess.run(["mongosh", "--quiet", "--eval", js], check=True, capture_output=True)
    yield {"token": token, "user_id": user_id, "email": email}
    # cleanup
    cleanup_js = f"""
use('test_database');
db.users.deleteOne({{user_id: '{user_id}'}});
db.user_sessions.deleteMany({{user_id: '{user_id}'}});
db.sessions.deleteMany({{user_id: '{user_id}'}});
db.tasks.deleteMany({{user_id: '{user_id}'}});
db.goals.deleteMany({{user_id: '{user_id}'}});
db.diet_logs.deleteMany({{user_id: '{user_id}'}});
"""
    subprocess.run(["mongosh", "--quiet", "--eval", cleanup_js], capture_output=True)


# ============ Guest mode (unauthenticated) ============

class TestGuestMode:
    def test_dashboard_stats_guest_returns_demo(self):
        r = requests.get(f"{API}/dashboard/stats")
        assert r.status_code == 200
        d = r.json()
        assert d["total_sessions"] >= 40, f"Expected >=40 demo sessions, got {d['total_sessions']}"

    def test_sessions_guest_returns_demo(self):
        r = requests.get(f"{API}/sessions")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) > 0
        assert all(s["user_id"] == "demo-user" for s in data)

    def test_tasks_guest_ok(self):
        r = requests.get(f"{API}/tasks")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_goals_guest_ok(self):
        r = requests.get(f"{API}/goals")
        assert r.status_code == 200

    def test_diet_logs_guest_ok(self):
        r = requests.get(f"{API}/diet/logs")
        assert r.status_code == 200

    def test_auth_me_guest_401(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401


# ============ Authed mode ============

class TestAuthed:
    def test_auth_me_returns_user(self, test_session):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {test_session['token']}"})
        assert r.status_code == 200
        d = r.json()
        assert d["user_id"] == test_session["user_id"]
        assert d["email"] == test_session["email"]
        assert d["name"] == "Test Auth User"

    def test_sessions_authed_empty_not_demo(self, test_session):
        r = requests.get(f"{API}/sessions", headers={"Authorization": f"Bearer {test_session['token']}"})
        assert r.status_code == 200
        data = r.json()
        # Must NOT include demo-user data
        assert all(s["user_id"] != "demo-user" for s in data)

    def test_create_session_authed_isolated(self, test_session):
        h = {"Authorization": f"Bearer {test_session['token']}"}
        payload = {"module": "memory", "score": 100, "accuracy": 80.0, "duration_seconds": 30}
        r = requests.post(f"{API}/sessions", json=payload, headers=h)
        assert r.status_code == 200
        created = r.json()
        assert created["user_id"] == test_session["user_id"]
        assert created["score"] == 100

        # Verify it appears in the authed user's list
        r2 = requests.get(f"{API}/sessions", headers=h)
        assert r2.status_code == 200
        assert any(s["id"] == created["id"] for s in r2.json())

        # Verify it does NOT appear in guest (demo) list
        r3 = requests.get(f"{API}/sessions")
        assert r3.status_code == 200
        assert not any(s["id"] == created["id"] for s in r3.json())

    def test_create_task_authed_isolated(self, test_session):
        h = {"Authorization": f"Bearer {test_session['token']}"}
        payload = {"title": "TEST_authed_task", "description": "x", "priority": "high", "scheduled_date": "2026-01-15"}
        r = requests.post(f"{API}/tasks", json=payload, headers=h)
        assert r.status_code == 200, r.text
        created = r.json()
        assert created["user_id"] == test_session["user_id"], f"got {created['user_id']}"

        # Not in guest list
        rg = requests.get(f"{API}/tasks")
        assert rg.status_code == 200
        assert not any(t.get("id") == created["id"] for t in rg.json())

    def test_create_goal_authed_isolated(self, test_session):
        h = {"Authorization": f"Bearer {test_session['token']}"}
        payload = {"title": "TEST_authed_goal", "description": "y", "target_date": "2026-12-31", "milestones": []}
        r = requests.post(f"{API}/goals", json=payload, headers=h)
        assert r.status_code == 200, r.text
        created = r.json()
        assert created["user_id"] == test_session["user_id"], f"got {created['user_id']}"

        rg = requests.get(f"{API}/goals")
        assert rg.status_code == 200
        assert not any(g.get("id") == created["id"] for g in rg.json())

    def test_create_diet_log_authed_isolated(self, test_session):
        h = {"Authorization": f"Bearer {test_session['token']}"}
        payload = {"meal_type": "breakfast", "item": "oats bowl", "food_items": ["oats"], "calories": 300, "protein_g": 10, "carbs_g": 40, "fat_g": 5, "logged_date": "2026-01-15"}
        r = requests.post(f"{API}/diet/logs", json=payload, headers=h)
        assert r.status_code == 200, r.text
        created = r.json()
        assert created["user_id"] == test_session["user_id"], f"got {created['user_id']}"

        rg = requests.get(f"{API}/diet/logs")
        assert rg.status_code == 200
        assert not any(d.get("id") == created["id"] for d in rg.json())

    def test_dashboard_stats_authed_scoped(self, test_session):
        r = requests.get(f"{API}/dashboard/stats",
                         headers={"Authorization": f"Bearer {test_session['token']}"})
        assert r.status_code == 200
        d = r.json()
        # authed user should have far fewer sessions than demo (which has 40+)
        assert d["total_sessions"] < 40


# ============ /auth/session endpoint ============

class TestAuthSession:
    def test_missing_header_400(self):
        r = requests.post(f"{API}/auth/session")
        assert r.status_code == 400

    def test_invalid_session_id_401(self):
        r = requests.post(f"{API}/auth/session", headers={"X-Session-ID": "invalid-fake-id-xyz"})
        assert r.status_code == 401


# ============ Logout ============

class TestLogout:
    def test_logout_deletes_session(self):
        # Create a throwaway session
        import subprocess
        ts = int(time.time() * 1000) + 1
        user_id = f"test-user-logout-{ts}"
        token = f"test_session_logout_{ts}"
        js = f"""
use('test_database');
db.users.insertOne({{user_id:'{user_id}', email:'logout.{ts}@example.com', name:'X', created_at:new Date().toISOString()}});
db.user_sessions.insertOne({{user_id:'{user_id}', session_token:'{token}', expires_at:new Date(Date.now()+7*86400000), created_at:new Date()}});
"""
        subprocess.run(["mongosh", "--quiet", "--eval", js], check=True, capture_output=True)

        h = {"Authorization": f"Bearer {token}"}
        # verify me works
        r0 = requests.get(f"{API}/auth/me", headers=h)
        assert r0.status_code == 200

        # logout
        r1 = requests.post(f"{API}/auth/logout", headers=h)
        assert r1.status_code == 200

        # me now 401
        r2 = requests.get(f"{API}/auth/me", headers=h)
        assert r2.status_code == 401

        subprocess.run(["mongosh", "--quiet", "--eval",
                        f"use('test_database'); db.users.deleteOne({{user_id:'{user_id}'}});"],
                       capture_output=True)


# ============ CORS ============

class TestCORS:
    def test_preflight_from_preview_origin(self):
        origin = "https://neuro-boost-hub.preview.emergentagent.com"
        r = requests.options(
            f"{API}/auth/me",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization",
            },
        )
        assert r.status_code in (200, 204), f"got {r.status_code} {r.text}"
        assert r.headers.get("access-control-allow-origin") == origin
        assert r.headers.get("access-control-allow-credentials", "").lower() == "true"
