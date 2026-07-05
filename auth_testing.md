# NeuroBoost Auth Testing Playbook

Auth stack: **Emergent-managed Google Auth** (hybrid with guest mode). Logged-out visitors see the shared `demo-user` data as a public showcase. Logged-in users get their own `user_id` scoped view.

## Test User & Session Setup

```bash
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Backend Test

```bash
# 1. /api/auth/me returns user (Bearer)
curl -X GET "https://neuro-boost-hub.preview.emergentagent.com/api/auth/me" \
  -H "Authorization: Bearer <SESSION_TOKEN>"

# 2. Protected endpoint scopes to the authed user (should not see demo data)
curl -X GET "https://neuro-boost-hub.preview.emergentagent.com/api/sessions" \
  -H "Authorization: Bearer <SESSION_TOKEN>"

# 3. Same endpoint without auth returns DEMO_USER data (guest mode)
curl -X GET "https://neuro-boost-hub.preview.emergentagent.com/api/sessions"

# 4. Logout invalidates session
curl -X POST "https://neuro-boost-hub.preview.emergentagent.com/api/auth/logout" \
  -H "Authorization: Bearer <SESSION_TOKEN>"

# 5. Post-logout /auth/me returns 401
curl -X GET "https://neuro-boost-hub.preview.emergentagent.com/api/auth/me" \
  -H "Authorization: Bearer <SESSION_TOKEN>"
```

## Browser Test

```python
# Set cookie then navigate as authenticated user
await page.context.add_cookies([{
    "name": "session_token",
    "value": "<SESSION_TOKEN>",
    "domain": "neuro-boost-hub.preview.emergentagent.com",
    "path": "/",
    "httpOnly": True,
    "secure": True,
    "sameSite": "None"
}])
await page.goto("https://neuro-boost-hub.preview.emergentagent.com/")
# Expect: header shows user avatar + name, sessions scoped to user, Sign-in button hidden.
```

## Cleanup

```bash
mongosh --eval "
use('test_database');
db.users.deleteMany({email: /test\.user\./});
db.user_sessions.deleteMany({session_token: /test_session/});
"
```

## Checklist
- [ ] `users` doc has `user_id` field (UUID)
- [ ] `user_sessions.user_id` matches `users.user_id` exactly
- [ ] All queries use `{"_id": 0}` projection
- [ ] Guest `GET /api/sessions` returns `demo-user` data (200)
- [ ] Authed `GET /api/sessions` returns empty or user-scoped data
- [ ] `/api/auth/me` returns user profile with valid session
- [ ] `/api/auth/me` returns 401 with invalid/expired session
- [ ] Cookie flags: httpOnly, secure, samesite=none

## Test Identities
No fixed Google test accounts — Emergent-managed auth lets any Google account sign in. For automated tests use the MongoDB-injected session token pattern above.
