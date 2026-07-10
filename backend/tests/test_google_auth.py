"""Tests for Emergent Google Auth endpoint /api/auth/google/session and regression on email/password auth."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ['REACT_APP_BACKEND_URL'].rstrip('/') if os.environ.get('REACT_APP_BACKEND_URL') else None
if not BASE_URL:
    # fall back to reading frontend .env
    with open('/app/frontend/.env') as f:
        for line in f:
            if line.startswith('REACT_APP_BACKEND_URL='):
                BASE_URL = line.split('=', 1)[1].strip().rstrip('/')
                break

API = f"{BASE_URL}/api"


# ---- Google session endpoint contract tests ----
class TestGoogleSessionEndpoint:
    def test_invalid_session_id_returns_401(self):
        r = requests.post(f"{API}/auth/google/session",
                          json={"session_id": "invalid-fake-session-id-xyz"},
                          timeout=30)
        assert r.status_code == 401, f"expected 401, got {r.status_code} body={r.text[:300]}"
        body = r.json()
        assert "detail" in body
        assert "invalid" in body["detail"].lower() or "expired" in body["detail"].lower()

    def test_empty_session_id_returns_400(self):
        r = requests.post(f"{API}/auth/google/session", json={"session_id": ""}, timeout=15)
        assert r.status_code == 400, f"expected 400, got {r.status_code} body={r.text[:300]}"
        assert "session" in r.json()["detail"].lower()

    def test_missing_session_id_returns_422(self):
        r = requests.post(f"{API}/auth/google/session", json={}, timeout=15)
        assert r.status_code == 422, f"expected 422, got {r.status_code} body={r.text[:300]}"

    def test_whitespace_only_session_id_returns_400(self):
        r = requests.post(f"{API}/auth/google/session", json={"session_id": "   "}, timeout=15)
        assert r.status_code == 400


# ---- Regression: email/password auth still works ----
class TestPasswordAuthRegression:
    def test_existing_test_user_login(self):
        r = requests.post(f"{API}/auth/login",
                          json={"email": "testuser@example.com", "password": "password123"},
                          timeout=15)
        assert r.status_code == 200, f"got {r.status_code} body={r.text[:300]}"
        data = r.json()
        assert "token" in data and data["token"]
        assert data["email"] == "testuser@example.com"

    def test_register_login_and_me_returns_picture_field(self):
        email = f"TEST_google_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register",
                          json={"email": email, "password": "password123", "name": "Test G"},
                          timeout=30)
        assert r.status_code == 200, r.text
        token = r.json()["token"]

        # login again
        r2 = requests.post(f"{API}/auth/login",
                           json={"email": email, "password": "password123"}, timeout=15)
        assert r2.status_code == 200
        token2 = r2.json()["token"]

        # /me includes picture field (may be null for password users)
        r3 = requests.get(f"{API}/auth/me",
                          headers={"Authorization": f"Bearer {token2}"}, timeout=15)
        assert r3.status_code == 200
        me = r3.json()
        assert "id" in me and "email" in me and "name" in me
        assert "picture" in me  # key present
        assert me["picture"] is None  # password user has no picture
        assert me["email"] == email.lower()


# ---- Simulated google-only user: cannot login via password ----
class TestGoogleOnlyUserCannotPasswordLogin:
    """Seed a google-only user directly in Mongo, confirm password login fails cleanly (401, no 500)."""

    def test_google_only_user_password_login_fails(self):
        import asyncio
        from motor.motor_asyncio import AsyncIOMotorClient

        mongo_url = os.environ.get('MONGO_URL')
        db_name = os.environ.get('DB_NAME')
        # backend/.env
        if not mongo_url:
            with open('/app/backend/.env') as f:
                for line in f:
                    if line.startswith('MONGO_URL='):
                        mongo_url = line.split('=', 1)[1].strip().strip('"').strip("'")
                    if line.startswith('DB_NAME='):
                        db_name = line.split('=', 1)[1].strip().strip('"').strip("'")

        email = f"test_google_only_{uuid.uuid4().hex[:8]}@example.com"
        user_id = str(uuid.uuid4())

        async def seed():
            client = AsyncIOMotorClient(mongo_url)
            db = client[db_name]
            await db.users.insert_one({
                "id": user_id,
                "email": email,
                "name": "Google Only",
                "picture": "https://example.com/pic.jpg",
                "password_hash": None,
                "auth_provider": "google",
                "created_at": "2026-01-01T00:00:00+00:00",
            })
            client.close()

        async def cleanup():
            client = AsyncIOMotorClient(mongo_url)
            db = client[db_name]
            await db.users.delete_one({"id": user_id})
            client.close()

        asyncio.get_event_loop().run_until_complete(seed())
        try:
            r = requests.post(f"{API}/auth/login",
                              json={"email": email, "password": "anything"}, timeout=15)
            # Must be 401 not 500 (bcrypt on None must be caught)
            assert r.status_code == 401, f"expected 401 got {r.status_code} body={r.text[:300]}"
        finally:
            asyncio.get_event_loop().run_until_complete(cleanup())
