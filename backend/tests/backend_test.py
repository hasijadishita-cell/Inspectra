"""Inspectra backend E2E API tests."""
import os
import io
import uuid
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://ai-inspect-3.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"

# Small valid 1x1 PNG
PNG_1x1 = bytes.fromhex(
    "89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C489"
    "0000000A49444154789C63000100000500010D0A2DB40000000049454E44AE426082"
)


@pytest.fixture(scope="session")
def session():
    return requests.Session()


@pytest.fixture(scope="session")
def user_a(session):
    email = f"TEST_a_{uuid.uuid4().hex[:8]}@example.com"
    r = session.post(f"{API}/auth/register", json={"email": email, "password": "password123", "name": "Alice"})
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "password": "password123", "token": data["token"], "id": data["id"]}


@pytest.fixture(scope="session")
def user_b(session):
    email = f"TEST_b_{uuid.uuid4().hex[:8]}@example.com"
    r = session.post(f"{API}/auth/register", json={"email": email, "password": "password123", "name": "Bob"})
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "password": "password123", "token": data["token"], "id": data["id"]}


def auth_headers(u):
    return {"Authorization": f"Bearer {u['token']}"}


# -------- Auth --------
class TestAuth:
    def test_register_returns_token(self, user_a):
        assert user_a["token"]
        assert user_a["id"]

    def test_login_success(self, session, user_a):
        r = requests.post(f"{API}/auth/login", json={"email": user_a["email"], "password": user_a["password"]})
        assert r.status_code == 200
        assert r.json()["token"]

    def test_login_bad_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": "nonexistent@example.com", "password": "wrong"})
        assert r.status_code == 401

    def test_me_endpoint(self, user_a):
        r = requests.get(f"{API}/auth/me", headers=auth_headers(user_a))
        assert r.status_code == 200
        assert r.json()["email"] == user_a["email"].lower()

    def test_inspections_requires_auth(self):
        r = requests.get(f"{API}/inspections")
        assert r.status_code == 401


# -------- Sample seed & inspections --------
class TestInspections:
    def test_seed_sample_created(self, user_a):
        r = requests.get(f"{API}/inspections", headers=auth_headers(user_a))
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        assert any("Sample Inspection" in i.get("name", "") for i in items)

    def test_stats(self, user_a):
        r = requests.get(f"{API}/inspections/stats", headers=auth_headers(user_a))
        assert r.status_code == 200
        data = r.json()
        assert data["total"] >= 1
        assert data["Draft"] >= 1

    def test_create_inspection_and_get(self, user_a):
        payload = {
            "name": "TEST_Insp_1",
            "address": "1 Test St",
            "inspection_type": "Entry",
            "inspection_date": "2026-01-15",
            "tenant_name": "T",
            "inspector_name": "Alice",
        }
        r = requests.post(f"{API}/inspections", headers=auth_headers(user_a), json=payload)
        assert r.status_code == 200, r.text
        insp = r.json()
        assert insp["id"]
        pytest.insp_id = insp["id"]

        g = requests.get(f"{API}/inspections/{insp['id']}", headers=auth_headers(user_a))
        assert g.status_code == 200
        assert g.json()["name"] == "TEST_Insp_1"

    def test_update_inspection_with_room(self, user_a):
        iid = pytest.insp_id
        room = {"name": "Living Room", "condition": "Good", "notes": "clean", "photos": [], "findings": [
            {"id": str(uuid.uuid4()), "text": "manual note", "source": "manual", "confirmed": True}
        ]}
        r = requests.put(f"{API}/inspections/{iid}", headers=auth_headers(user_a),
                         json={"rooms": [room], "status": "In Progress"})
        assert r.status_code == 200
        doc = r.json()
        assert len(doc["rooms"]) == 1
        assert doc["status"] == "In Progress"


# -------- Photos --------
class TestPhotos:
    def test_upload_valid_image(self, user_a):
        files = {"file": ("t.png", io.BytesIO(PNG_1x1), "image/png")}
        r = requests.post(f"{API}/photos/upload", headers=auth_headers(user_a), files=files)
        assert r.status_code == 200, r.text
        pytest.photo_id = r.json()["id"]

    def test_upload_rejects_non_image(self, user_a):
        files = {"file": ("t.txt", io.BytesIO(b"hello"), "text/plain")}
        r = requests.post(f"{API}/photos/upload", headers=auth_headers(user_a), files=files)
        assert r.status_code == 400

    def test_get_photo_with_query_auth(self, user_a):
        pid = pytest.photo_id
        r = requests.get(f"{API}/photos/{pid}?auth={user_a['token']}")
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/")

    def test_get_photo_forbidden_for_other_user(self, user_a, user_b):
        pid = pytest.photo_id
        r = requests.get(f"{API}/photos/{pid}?auth={user_b['token']}")
        assert r.status_code == 404


# -------- AI --------
class TestAI:
    def test_ai_returns_2_to_4_findings(self, user_a):
        r = requests.post(f"{API}/ai/analyze", headers=auth_headers(user_a),
                          json={"photo_ids": ["a", "b"], "room_name": "Kitchen"})
        assert r.status_code == 200
        data = r.json()
        assert 2 <= len(data["findings"]) <= 4
        assert all(f["source"] == "ai" and f["confirmed"] is False for f in data["findings"])
        assert "disclaimer" in data


# -------- PDF --------
class TestPDF:
    def test_export_pdf(self, user_a):
        iid = pytest.insp_id
        r = requests.get(f"{API}/inspections/{iid}/report.pdf?auth={user_a['token']}")
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert len(r.content) > 500


# -------- Isolation --------
class TestIsolation:
    def test_user_b_cannot_read_a_inspection(self, user_b):
        iid = pytest.insp_id
        r = requests.get(f"{API}/inspections/{iid}", headers=auth_headers(user_b))
        assert r.status_code == 404


# -------- Cleanup --------
class TestZDelete:
    def test_delete_inspection(self, user_a):
        iid = pytest.insp_id
        r = requests.delete(f"{API}/inspections/{iid}", headers=auth_headers(user_a))
        assert r.status_code == 200
        g = requests.get(f"{API}/inspections/{iid}", headers=auth_headers(user_a))
        assert g.status_code == 404
