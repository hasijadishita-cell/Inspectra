"""Auth bug regression tests — register+login with whitespace/case normalization."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # Fallback to frontend .env
    from pathlib import Path
    env_file = Path("/app/frontend/.env")
    for line in env_file.read_text().splitlines():
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

API = f"{BASE_URL}/api"


def _uniq_email(tag=""):
    return f"TEST_{tag}_{uuid.uuid4().hex[:10]}@example.com"


class TestAuthBugFix:
    """Core bug: register then login with same creds must succeed."""

    def test_register_then_login_same_creds(self):
        email = _uniq_email("core")
        pw = "MyPass2026"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "Core User"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["email"] == email.lower()
        assert "token" in data and len(data["token"]) > 20

        # Now login with SAME creds
        r2 = requests.post(f"{API}/auth/login", json={"email": email, "password": pw})
        assert r2.status_code == 200, f"LOGIN FAILED (core bug): {r2.status_code} {r2.text}"
        d2 = r2.json()
        assert "token" in d2

        # /me with bearer
        r3 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {d2['token']}"})
        assert r3.status_code == 200
        assert r3.json()["email"] == email.lower()

    def test_trailing_whitespace_password(self):
        email = _uniq_email("trail")
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": "MyPass2026  ", "name": "T"})
        assert r.status_code == 200, r.text
        # login with clean password
        r2 = requests.post(f"{API}/auth/login", json={"email": email, "password": "MyPass2026"})
        assert r2.status_code == 200, r2.text

    def test_email_case_and_whitespace(self):
        raw_email = f"  Test.User+bug_{uuid.uuid4().hex[:6]}@Example.COM  "
        clean_email = raw_email.strip().lower()
        r = requests.post(f"{API}/auth/register", json={"email": raw_email, "password": "MyPass2026", "name": "Case"})
        assert r.status_code == 200, r.text
        assert r.json()["email"] == clean_email
        # login with clean
        r2 = requests.post(f"{API}/auth/login", json={"email": clean_email, "password": "MyPass2026"})
        assert r2.status_code == 200, r2.text

    def test_interior_spaces_preserved(self):
        email = _uniq_email("interior")
        pw = "hello world 2026"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "Int"})
        assert r.status_code == 200, r.text
        r2 = requests.post(f"{API}/auth/login", json={"email": email, "password": pw})
        assert r2.status_code == 200, r2.text
        # wrong: with trimmed version should fail
        r3 = requests.post(f"{API}/auth/login", json={"email": email, "password": "helloworld2026"})
        assert r3.status_code == 401

    def test_existing_seed_user_login(self):
        # Ensure exists
        requests.post(f"{API}/auth/register", json={
            "email": "testuser@example.com", "password": "password123", "name": "Test User"
        })
        r = requests.post(f"{API}/auth/login", json={
            "email": "testuser@example.com", "password": "password123"
        })
        assert r.status_code == 200, r.text

    def test_password_validation(self):
        # whitespace only (short raw -> Pydantic 422 OR post-trim 400)
        r = requests.post(f"{API}/auth/register", json={"email": _uniq_email("wsp"), "password": "   ", "name": "N"})
        assert r.status_code in (400, 422), r.text
        # 8 spaces raw -> passes pydantic (len>=6), trims to '' -> should be 400
        r_ws = requests.post(f"{API}/auth/register", json={"email": _uniq_email("wsp2"), "password": "        ", "name": "N"})
        assert r_ws.status_code == 400, r_ws.text
        # 'a b' -> 3 raw -> pydantic 422
        r2 = requests.post(f"{API}/auth/register", json={"email": _uniq_email("ab"), "password": "a b", "name": "N"})
        assert r2.status_code in (400, 422), r2.text
        # exactly 6 char valid
        email = _uniq_email("six")
        r3 = requests.post(f"{API}/auth/register", json={"email": email, "password": "abcdef", "name": "N"})
        assert r3.status_code == 200, r3.text
        r4 = requests.post(f"{API}/auth/login", json={"email": email, "password": "abcdef"})
        assert r4.status_code == 200

    def test_duplicate_register(self):
        email = _uniq_email("dup")
        pw = "MyPass2026"
        r1 = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "D"})
        assert r1.status_code == 200
        r2 = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "D"})
        assert r2.status_code == 400
        assert "already" in r2.json().get("detail", "").lower()
        # correct login
        r3 = requests.post(f"{API}/auth/login", json={"email": email, "password": pw})
        assert r3.status_code == 200
        # wrong password
        r4 = requests.post(f"{API}/auth/login", json={"email": email, "password": "WrongPass1"})
        assert r4.status_code == 401

    def test_jwt_and_logout(self):
        email = _uniq_email("jwt")
        pw = "MyPass2026"
        requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "J"})
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": pw})
        assert r.status_code == 200
        token = r.json()["token"]
        me = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["email"] == email.lower()
        # logout endpoint
        lo = requests.post(f"{API}/auth/logout")
        assert lo.status_code == 200
        # without token /me = 401
        me2 = requests.get(f"{API}/auth/me")
        assert me2.status_code == 401

    def test_no_duplicate_rows(self):
        email = _uniq_email("nodup")
        pw = "MyPass2026"
        r1 = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "X"})
        assert r1.status_code == 200
        # rapid duplicate
        for _ in range(3):
            rr = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "X"})
            assert rr.status_code == 400
        # login still works, single row
        rl = requests.post(f"{API}/auth/login", json={"email": email, "password": pw})
        assert rl.status_code == 200
