Emergent Auth Testing Playbook (Google Sign-in) — see /app/backend/server.py `/api/auth/google/session` endpoint.

## Flow
1. Frontend redirects to `https://auth.emergentagent.com/?redirect={origin}/app`
2. User authenticates with Google; lands at `{origin}/app#session_id={id}`
3. AuthCallback.jsx intercepts, POSTs session_id to `/api/auth/google/session`
4. Backend calls Emergent `session-data` endpoint, looks up/creates user by email, issues our JWT, returns token
5. Client stores JWT in localStorage under `inspectra_token` — same key as email/password auth

## Manual test steps
- Visit /login, click "Continue with Google"
- Authenticate with any Google account
- Should land on /app dashboard with sample inspection seeded

REMINDER: DO NOT hardcode redirect URLs or add fallbacks.
