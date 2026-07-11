from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import uuid
import logging
import mimetypes
from types import SimpleNamespace
import jwt
from jwt import PyJWKClient
import httpx
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal
from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, UploadFile, File, Query, Header
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image as RLImage, PageBreak

import json
import re

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# --------------------------
# Config
# --------------------------
def required_env(name: str) -> str:
    value = os.environ.get(name, '').strip()
    if not value:
        raise RuntimeError(
            f"Missing required environment variable {name}. "
            "Copy backend/.env.example to backend/.env and add the required value."
        )
    return value


APP_NAME = os.environ.get('APP_NAME', 'inspectra')
STORAGE_DIR = Path(os.environ.get('STORAGE_DIR', ROOT_DIR / 'local_storage')).resolve()

SUPABASE_URL = required_env('SUPABASE_URL').rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = required_env('SUPABASE_SERVICE_ROLE_KEY')
SUPABASE_JWKS_URL = f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"
SUPABASE_ISSUER = f"{SUPABASE_URL}/auth/v1"
SUPABASE_AUDIENCE = "authenticated"

_jwks_client = PyJWKClient(SUPABASE_JWKS_URL)

class SupabaseQuery:
    def __init__(self, table, filters, projection=None):
        self.table = table
        self.filters = filters
        self.projection = projection
        self.order = None

    def sort(self, field, direction):
        self.order = (field, direction)
        return self

    async def to_list(self, limit):
        params = self.table.params(self.filters, self.projection)
        params["limit"] = str(limit)
        if self.order:
            field, direction = self.order
            params["order"] = f"{field}.{'desc' if direction == -1 else 'asc'}"
        return await self.table.request("GET", params=params)


class SupabaseTable:
    def __init__(self, name):
        self.name = name

    @property
    def url(self):
        return f"{SUPABASE_URL}/rest/v1/{self.name}"

    @property
    def headers(self):
        return {
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
            "Content-Type": "application/json",
        }

    def params(self, filters, projection=None):
        params = {"select": "*"}
        for key, value in filters.items():
            if key.startswith("_"):
                continue
            if value is None:
                params[key] = "is.null"
            elif isinstance(value, bool):
                params[key] = f"eq.{str(value).lower()}"
            else:
                params[key] = f"eq.{value}"
        return params

    async def request(self, method, params=None, json_body=None, prefer=None):
        headers = self.headers
        if prefer:
            headers["Prefer"] = prefer
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.request(method, self.url, headers=headers, params=params, json=json_body)
        if response.status_code >= 400:
            logger.error("Supabase %s %s failed: %s", method, self.name, response.text)
            raise HTTPException(status_code=502, detail="Supabase database request failed")
        if not response.content:
            return []
        return response.json()

    async def find_one(self, filters, projection=None):
        params = self.params(filters, projection)
        params["limit"] = "1"
        rows = await self.request("GET", params=params)
        return rows[0] if rows else None

    def find(self, filters, projection=None):
        return SupabaseQuery(self, filters, projection)

    async def insert_one(self, document):
        payload = {k: v for k, v in document.items() if k != "_id"}
        await self.request("POST", json_body=payload, prefer="return=minimal")
        return SimpleNamespace(inserted_id=payload.get("id"))

    async def update_one(self, filters, update):
        rows = await self.request(
            "PATCH",
            params=self.params(filters),
            json_body=update.get("$set", update),
            prefer="return=representation",
        )
        return SimpleNamespace(matched_count=len(rows), modified_count=len(rows))

    async def delete_one(self, filters):
        rows = await self.request("DELETE", params=self.params(filters), prefer="return=representation")
        return SimpleNamespace(deleted_count=len(rows))

    async def delete_many(self, filters):
        rows = await self.request("DELETE", params=self.params(filters), prefer="return=representation")
        return SimpleNamespace(deleted_count=len(rows))


class SupabaseDatabase:
    users = SupabaseTable("inspectra_users")
    inspections = SupabaseTable("inspectra_inspections")
    photos = SupabaseTable("inspectra_photos")
    chat_sessions = SupabaseTable("inspectra_chat_sessions")
    chat_messages = SupabaseTable("inspectra_chat_messages")


db = SupabaseDatabase()

app = FastAPI(title="Inspectra API")
api_router = APIRouter(prefix="/api")

# --------------------------
# Local filesystem storage helper
# --------------------------
def init_storage() -> Path:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    return STORAGE_DIR

def _storage_path(path: str) -> Path:
    root = init_storage()
    target = (root / path).resolve()
    if root != target and root not in target.parents:
        raise ValueError("Invalid storage path")
    return target

def put_object(path: str, data: bytes, content_type: str) -> dict:
    target = _storage_path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return {"path": path, "size": len(data), "content_type": content_type}

def get_object(path: str) -> tuple:
    target = _storage_path(path)
    if not target.is_file():
        raise FileNotFoundError(path)
    content_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    return target.read_bytes(), content_type

# --------------------------
# Auth: Supabase JWT verification
# --------------------------
def _decode_supabase_jwt(token: str) -> dict:
    """Verify a Supabase JWT using JWKS (asymmetric ES256/RS256) with a fallback
    to unverified header inspection for descriptive error messages. Verifies
    issuer + audience claims."""
    try:
        signing_key = _jwks_client.get_signing_key_from_jwt(token)
        alg = jwt.get_unverified_header(token).get("alg", "ES256")
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=[alg],
            audience=SUPABASE_AUDIENCE,
            issuer=SUPABASE_ISSUER,
            options={"require": ["exp", "sub"]},
        )
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired — please sign in again")
    except jwt.InvalidTokenError as e:
        logger.warning(f"Supabase JWT invalid: {e}")
        raise HTTPException(status_code=401, detail="Invalid session token")
    except Exception as e:
        logger.error(f"JWT verify failed: {e}")
        raise HTTPException(status_code=401, detail="Unable to verify session")

async def _get_or_create_user(claims: dict) -> dict:
    """Look up (or create + seed) the internal user record for a Supabase-authenticated
    user. Existing users are linked by email; new users get a fresh sample inspection.
    Returns the internal user dict."""
    sub = claims["sub"]
    email = (claims.get("email") or "").strip().lower()
    meta = claims.get("user_metadata") or {}
    app_meta = claims.get("app_metadata") or {}
    name = (meta.get("full_name") or meta.get("name") or (email.split("@")[0] if email else "User")).strip()
    picture = meta.get("avatar_url") or meta.get("picture") or None
    provider = app_meta.get("provider") or "supabase"

    # 1) Match by supabase_user_id
    user = await db.users.find_one({"supabase_user_id": sub})
    if user:
        return user

    # 2) Legacy account linking by email
    if email:
        user = await db.users.find_one({"email": email})
        if user:
            await db.users.update_one(
                {"id": user["id"]},
                {"$set": {
                    "supabase_user_id": sub,
                    "picture": picture or user.get("picture"),
                    "auth_provider": provider,
                }},
            )
            user["supabase_user_id"] = sub
            user["picture"] = picture or user.get("picture")
            user["auth_provider"] = provider
            return user

    # 3) Brand-new Supabase user — create + seed
    user_doc = {
        "id": sub,               # use Supabase user id as our internal id going forward
        "supabase_user_id": sub,
        "email": email,
        "name": name,
        "picture": picture,
        "auth_provider": provider,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    try:
        await seed_sample_inspection(sub, name)
    except Exception as e:
        logger.warning(f"Sample seed failed for {sub}: {e}")
    return user_doc

async def get_current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = auth[7:].strip()
    claims = _decode_supabase_jwt(token)
    user = await _get_or_create_user(claims)
    # Return a clean dict for downstream handlers
    return {
        "id": user["id"],
        "email": user.get("email", ""),
        "name": user.get("name", ""),
        "picture": user.get("picture"),
        "supabase_user_id": user.get("supabase_user_id"),
    }

# --------------------------
# Models
# --------------------------
class RoomInput(BaseModel):
    name: str
    condition: Optional[Literal["Good", "Fair", "Poor", "Requires Attention"]] = None
    notes: Optional[str] = ""
    photos: List[dict] = []
    findings: List[dict] = []

class InspectionCreate(BaseModel):
    name: str
    address: str
    inspection_type: Literal["Entry", "Routine", "Exit", "Other"]
    inspection_date: str  # ISO date string
    tenant_name: Optional[str] = ""
    inspector_name: str
    status: Literal["Draft", "In Progress", "Completed"] = "Draft"
    rooms: List[RoomInput] = []

class InspectionUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    inspection_type: Optional[Literal["Entry", "Routine", "Exit", "Other"]] = None
    inspection_date: Optional[str] = None
    tenant_name: Optional[str] = None
    inspector_name: Optional[str] = None
    status: Optional[Literal["Draft", "In Progress", "Completed"]] = None
    rooms: Optional[List[RoomInput]] = None

# --------------------------
# Auth endpoints (Supabase-backed)
# --------------------------
@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "picture": user.get("picture"),
    }

@api_router.post("/auth/bootstrap")
async def bootstrap(user: dict = Depends(get_current_user)):
    """Called by the frontend after a Supabase login/signup to ensure the Postgres
    user record exists and is linked to the Supabase user id. get_current_user
    already performs the link/create; this endpoint just returns the result."""
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "picture": user.get("picture"),
        "supabase_user_id": user.get("supabase_user_id"),
    }

# --- Deprecated legacy endpoints (kept as 410 Gone so old clients get a clear msg) ---
_LEGACY_MSG = "This endpoint has been migrated to Supabase Auth. Use the frontend Supabase flows."

@api_router.post("/auth/register")
async def _deprecated_register():
    raise HTTPException(status_code=410, detail=_LEGACY_MSG)

@api_router.post("/auth/login")
async def _deprecated_login():
    raise HTTPException(status_code=410, detail=_LEGACY_MSG)

@api_router.post("/auth/logout")
async def _deprecated_logout():
    # Client handles Supabase logout locally; always OK.
    return {"ok": True}

@api_router.post("/auth/google/session")
async def _deprecated_google_session():
    raise HTTPException(status_code=410, detail=_LEGACY_MSG)

# --------------------------
# Inspections CRUD
# --------------------------
@api_router.get("/inspections")
async def list_inspections(user: dict = Depends(get_current_user)):
    items = await db.inspections.find({"user_id": user["id"]}, {"_id": 0}).sort("updated_at", -1).to_list(500)
    return items

@api_router.get("/inspections/stats")
async def inspection_stats(user: dict = Depends(get_current_user)):
    counts = {"Draft": 0, "In Progress": 0, "Completed": 0}
    items = await db.inspections.find({"user_id": user["id"]}).to_list(500)
    for item in items:
        status = item.get("status")
        if status in counts:
            counts[status] += 1
    total = counts["Draft"] + counts["In Progress"] + counts["Completed"]
    return {"total": total, **counts}

@api_router.post("/inspections")
async def create_inspection(payload: InspectionCreate, user: dict = Depends(get_current_user)):
    doc = payload.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["user_id"] = user["id"]
    now = datetime.now(timezone.utc).isoformat()
    doc["created_at"] = now
    doc["updated_at"] = now
    # ensure each room has an id
    for room in doc.get("rooms", []):
        if "id" not in room:
            room["id"] = str(uuid.uuid4())
    await db.inspections.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.get("/inspections/{inspection_id}")
async def get_inspection(inspection_id: str, user: dict = Depends(get_current_user)):
    doc = await db.inspections.find_one({"id": inspection_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Inspection not found")
    return doc

@api_router.put("/inspections/{inspection_id}")
async def update_inspection(inspection_id: str, payload: InspectionUpdate, user: dict = Depends(get_current_user)):
    existing = await db.inspections.find_one({"id": inspection_id, "user_id": user["id"]})
    if not existing:
        raise HTTPException(status_code=404, detail="Inspection not found")
    update = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if "rooms" in update:
        for room in update["rooms"]:
            if "id" not in room:
                room["id"] = str(uuid.uuid4())
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.inspections.update_one({"id": inspection_id, "user_id": user["id"]}, {"$set": update})
    doc = await db.inspections.find_one({"id": inspection_id, "user_id": user["id"]}, {"_id": 0})
    return doc

@api_router.delete("/inspections/{inspection_id}")
async def delete_inspection(inspection_id: str, user: dict = Depends(get_current_user)):
    res = await db.inspections.delete_one({"id": inspection_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Inspection not found")
    return {"ok": True}

# --------------------------
# Photo upload / serve
# --------------------------
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
EXT_MAP = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10MB

@api_router.post("/photos/upload")
async def upload_photo(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP, or GIF images allowed")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 10MB)")
    ext = EXT_MAP.get(content_type, "bin")
    photo_id = str(uuid.uuid4())
    path = f"{APP_NAME}/uploads/{user['id']}/{photo_id}.{ext}"
    result = put_object(path, data, content_type)
    doc = {
        "id": photo_id,
        "user_id": user["id"],
        "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": content_type,
        "size": result.get("size", len(data)),
        "is_deleted": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.photos.insert_one(doc)
    return {"id": photo_id, "url": f"/api/photos/{photo_id}", "content_type": content_type, "filename": file.filename}

async def _user_from_request_or_query(request: Request, auth: Optional[str] = None) -> dict:
    """For endpoints served to <img src=""> or <a download>: accept the JWT via
    the `?auth=<token>` query param when the Authorization header is missing."""
    token = None
    header = request.headers.get("Authorization", "")
    if header.startswith("Bearer "):
        token = header[7:].strip()
    elif auth:
        token = auth.strip()
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    claims = _decode_supabase_jwt(token)
    user = await _get_or_create_user(claims)
    return {"id": user["id"]}

@api_router.get("/photos/{photo_id}")
async def get_photo(photo_id: str, request: Request, auth: Optional[str] = Query(None)):
    user = await _user_from_request_or_query(request, auth)
    photo = await db.photos.find_one({"id": photo_id, "user_id": user["id"], "is_deleted": False})
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    data, ct = get_object(photo["storage_path"])
    return StreamingResponse(io.BytesIO(data), media_type=photo.get("content_type") or ct)

@api_router.delete("/photos/{photo_id}")
async def delete_photo(photo_id: str, user: dict = Depends(get_current_user)):
    res = await db.photos.update_one(
        {"id": photo_id, "user_id": user["id"]},
        {"$set": {"is_deleted": True}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Photo not found")
    return {"ok": True}

# --------------------------
# AI: local-compatible analysis + chat stubs
# --------------------------
CONDITION_VALUES = {"Good", "Fair", "Poor", "Requires Attention"}

VISION_SYSTEM_PROMPT = (
    "You are Inspectra, an expert residential property inspector. You will be shown "
    "one or more photos of a specific room or area and asked to produce a JSON object "
    "of concise, factual, professional findings. "
    "You must respond with STRICT JSON only (no markdown, no code fences, no prose) "
    'in this exact shape: {"findings": ["...", "..."], "suggested_condition": '
    '"Good | Fair | Poor | Requires Attention", "summary": "one-sentence overall summary"}. '
    "Rules: 2-6 findings max, each 6-18 words, describe only visible defects/wear/"
    "notable features (no speculation about causes or dollar figures). If nothing "
    "is wrong, return one finding like 'No obvious damage detected.' and condition 'Good'. "
    "Condition rubric: Good=no defects, Fair=minor cosmetic wear, Poor=significant wear "
    "or multiple defects, Requires Attention=safety/urgent maintenance issue."
)

class AnalyzeInput(BaseModel):
    photo_ids: List[str] = []
    room_name: Optional[str] = None

def _extract_json(text: str) -> dict:
    """Best-effort strict JSON extraction from LLM output."""
    text = (text or "").strip()
    # Strip markdown fences if present
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except Exception:
        # find first { ... } block
        m = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if m:
            try:
                return json.loads(m.group(0))
            except Exception:
                pass
    return {}

async def _gemini_analyze(image_bytes_list: list, room_name: Optional[str]) -> dict:
    room = (room_name or "room").strip()
    count = len(image_bytes_list)
    return {
        "findings": ["No obvious damage detected; verify the photos during manual review."],
        "suggested_condition": "Good",
        "summary": f"Local analysis stub reviewed {count} photo(s) for {room}.",
    }

@api_router.post("/ai/analyze")
async def analyze_photos(payload: AnalyzeInput, user: dict = Depends(get_current_user)):
    if not payload.photo_ids:
        raise HTTPException(status_code=400, detail="At least one photo is required")
    # Load photo bytes from storage (only user's own photos)
    image_bytes_list = []
    for pid in payload.photo_ids[:6]:  # cap to 6 for cost/latency
        photo = await db.photos.find_one({"id": pid, "user_id": user["id"], "is_deleted": False})
        if not photo:
            continue
        try:
            data, _ = get_object(photo["storage_path"])
            image_bytes_list.append(data)
        except Exception as e:
            logger.warning(f"Skipping photo {pid}: {e}")
    if not image_bytes_list:
        raise HTTPException(status_code=400, detail="No accessible photos to analyse")

    result = await _gemini_analyze(image_bytes_list, payload.room_name)
    findings = [
        {"id": str(uuid.uuid4()), "text": t, "source": "ai", "confirmed": False}
        for t in result["findings"]
    ]
    return {
        "findings": findings,
        "suggested_condition": result["suggested_condition"],
        "summary": result["summary"],
        "disclaimer": "AI findings are suggestions only and require human confirmation before inclusion in the final report.",
    }

# --------------------------
# AI: Inspector Assistant chat (SSE streaming, persisted history)
# --------------------------
CHAT_SYSTEM_PROMPT = (
    "You are Inspectra Assistant, an AI helper for property inspectors, landlords, and "
    "property managers. You help draft inspection notes, summarise reports, write "
    "tenant/landlord communications, and answer questions about property condition, "
    "maintenance, and inspection best practice. Keep answers concise, professional, "
    "and structured (short paragraphs, bullet lists where useful). If the user gives "
    "you inspection context, ground your answer in it. Always remind users to verify "
    "any legal, safety, or code-compliance guidance with a licensed professional."
)

class ChatSendInput(BaseModel):
    session_id: Optional[str] = None
    message: str
    inspection_id: Optional[str] = None  # optional: attach inspection context

async def _build_inspection_context(inspection_id: str, user_id: str) -> str:
    insp = await db.inspections.find_one({"id": inspection_id, "user_id": user_id}, {"_id": 0})
    if not insp:
        return ""
    rooms_summary = []
    for r in insp.get("rooms", []):
        confirmed = [f["text"] for f in (r.get("findings") or []) if f.get("confirmed") or f.get("source") == "manual"]
        rooms_summary.append(
            f"- {r.get('name')}: condition={r.get('condition') or 'N/A'}; "
            f"notes={(r.get('notes') or '').strip()[:200] or 'none'}; "
            f"findings={'; '.join(confirmed) if confirmed else 'none'}"
        )
    return (
        f"Inspection context — Name: {insp.get('name')} | Address: {insp.get('address')} | "
        f"Type: {insp.get('inspection_type')} | Date: {insp.get('inspection_date')} | "
        f"Tenant: {insp.get('tenant_name') or 'N/A'} | Inspector: {insp.get('inspector_name')} | "
        f"Status: {insp.get('status')}\nRooms:\n" + "\n".join(rooms_summary)
    )

@api_router.get("/ai/chat/sessions")
async def list_chat_sessions(user: dict = Depends(get_current_user)):
    items = await db.chat_sessions.find({"user_id": user["id"]}, {"_id": 0}).sort("updated_at", -1).to_list(100)
    return items

@api_router.post("/ai/chat/sessions")
async def create_chat_session(user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    sess = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "title": "New chat",
        "created_at": now,
        "updated_at": now,
    }
    await db.chat_sessions.insert_one(sess)
    sess.pop("_id", None)
    return sess

@api_router.get("/ai/chat/sessions/{session_id}/messages")
async def list_chat_messages(session_id: str, user: dict = Depends(get_current_user)):
    sess = await db.chat_sessions.find_one({"id": session_id, "user_id": user["id"]})
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    items = await db.chat_messages.find(
        {"session_id": session_id, "user_id": user["id"]}, {"_id": 0}
    ).sort("created_at", 1).to_list(500)
    return items

@api_router.delete("/ai/chat/sessions/{session_id}")
async def delete_chat_session(session_id: str, user: dict = Depends(get_current_user)):
    res = await db.chat_sessions.delete_one({"id": session_id, "user_id": user["id"]})
    await db.chat_messages.delete_many({"session_id": session_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"ok": True}

@api_router.post("/ai/chat/send")
async def chat_send(payload: ChatSendInput, user: dict = Depends(get_current_user)):
    if not (payload.message or "").strip():
        raise HTTPException(status_code=400, detail="Message is empty")

    # Get or create session
    session_id = payload.session_id
    if session_id:
        sess = await db.chat_sessions.find_one({"id": session_id, "user_id": user["id"]})
        if not sess:
            raise HTTPException(status_code=404, detail="Session not found")
    else:
        session_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        await db.chat_sessions.insert_one({
            "id": session_id,
            "user_id": user["id"],
            "title": (payload.message.strip()[:60] or "New chat"),
            "created_at": now,
            "updated_at": now,
        })

    # Load history
    history = await db.chat_messages.find(
        {"session_id": session_id, "user_id": user["id"]}, {"_id": 0}
    ).sort("created_at", 1).to_list(200)

    # Persist user message
    now_iso = datetime.now(timezone.utc).isoformat()
    user_msg = {
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "user_id": user["id"],
        "role": "user",
        "content": payload.message,
        "created_at": now_iso,
    }
    await db.chat_messages.insert_one(dict(user_msg))

    prefix_parts = []
    if payload.inspection_id:
        ctx = await _build_inspection_context(payload.inspection_id, user["id"])
        if ctx:
            prefix_parts.append(f"[CONTEXT]\n{ctx}\n[/CONTEXT]")
    # Include prior conversation as plain text (library holds per-session, but we're
    # re-instantiating; feed prior turns into the prompt).
    if history:
        convo_lines = []
        for m in history[-20:]:  # last 20 turns
            role = m.get("role", "user").upper()
            convo_lines.append(f"{role}: {m.get('content','')}")
        prefix_parts.append("[PRIOR CONVERSATION]\n" + "\n".join(convo_lines) + "\n[/PRIOR CONVERSATION]")
    prefix_parts.append(f"USER: {payload.message}")
    prompt = "\n\n".join(prefix_parts)

    async def event_generator():
        assistant_text = (
            "Local AI mode is active. I can store this conversation, but generated "
            "inspection guidance is unavailable until a public AI provider is configured. "
            f"Your message was: {payload.message.strip()}"
        )
        collected = []
        for chunk in assistant_text.split(" "):
            token = chunk + " "
            collected.append(token)
            yield f"event: token\ndata: {token}\n\n"
        # Persist assistant message + update session
        assistant_text = "".join(collected).strip()
        if assistant_text:
            await db.chat_messages.insert_one({
                "id": str(uuid.uuid4()),
                "session_id": session_id,
                "user_id": user["id"],
                "role": "assistant",
                "content": assistant_text,
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        await db.chat_sessions.update_one(
            {"id": session_id, "user_id": user["id"]},
            {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}},
        )
        yield f"event: done\ndata: {session_id}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

# --------------------------
# PDF Report
# --------------------------
@api_router.get("/inspections/{inspection_id}/report.pdf")
async def export_report_pdf(inspection_id: str, request: Request, auth: Optional[str] = Query(None)):
    user = await _user_from_request_or_query(request, auth)
    user_id = user["id"]
    insp = await db.inspections.find_one({"id": inspection_id, "user_id": user_id}, {"_id": 0})
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found")

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2*cm, rightMargin=2*cm, topMargin=2*cm, bottomMargin=2*cm)
    styles = getSampleStyleSheet()
    story = []

    NAVY = colors.HexColor("#0F172A")
    BLUE = colors.HexColor("#0284C7")
    SLATE = colors.HexColor("#64748B")

    title_style = ParagraphStyle("title", parent=styles["Title"], textColor=NAVY, fontSize=22, spaceAfter=6)
    sub_style = ParagraphStyle("sub", parent=styles["Normal"], textColor=SLATE, fontSize=10, spaceAfter=12)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=NAVY, fontSize=14, spaceBefore=14, spaceAfter=8)
    body = ParagraphStyle("body", parent=styles["Normal"], textColor=NAVY, fontSize=10, leading=14)
    small = ParagraphStyle("small", parent=styles["Normal"], textColor=SLATE, fontSize=9, leading=12)

    story.append(Paragraph("Inspectra — Property Inspection Report", title_style))
    story.append(Paragraph(f"Generated {datetime.now(timezone.utc).strftime('%d %b %Y, %H:%M UTC')}", sub_style))

    # Property details
    prop_data = [
        ["Inspection Name", insp.get("name", "")],
        ["Property Address", insp.get("address", "")],
        ["Inspection Type", insp.get("inspection_type", "")],
        ["Inspection Date", insp.get("inspection_date", "")],
        ["Tenant", insp.get("tenant_name") or "—"],
        ["Inspector", insp.get("inspector_name", "")],
        ["Status", insp.get("status", "")],
    ]
    t = Table(prop_data, colWidths=[5*cm, 11*cm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
        ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
    ]))
    story.append(t)

    # Rooms
    for idx, room in enumerate(insp.get("rooms", [])):
        story.append(Paragraph(f"Room: {room.get('name', 'Unnamed')}", h2))
        cond = room.get("condition") or "—"
        story.append(Paragraph(f"<b>Condition:</b> {cond}", body))
        if room.get("notes"):
            story.append(Spacer(1, 6))
            story.append(Paragraph(f"<b>Inspector Notes:</b> {room['notes']}", body))

        findings = room.get("findings") or []
        confirmed = [f for f in findings if f.get("confirmed") or f.get("source") == "manual"]
        if confirmed:
            story.append(Spacer(1, 6))
            story.append(Paragraph("<b>Confirmed Findings:</b>", body))
            for f in confirmed:
                tag = " (AI)" if f.get("source") == "ai" else ""
                story.append(Paragraph(f"• {f.get('text', '')}{tag}", body))

        photos = room.get("photos") or []
        if photos:
            story.append(Spacer(1, 8))
            story.append(Paragraph(f"<b>Photos ({len(photos)}):</b>", body))
            # Embed up to 6 photos per room
            img_row = []
            for p in photos[:6]:
                photo_doc = await db.photos.find_one({"id": p.get("id"), "user_id": user_id, "is_deleted": False})
                if not photo_doc:
                    continue
                try:
                    data, _ = get_object(photo_doc["storage_path"])
                    img = RLImage(io.BytesIO(data), width=5*cm, height=3.5*cm, kind="proportional")
                    img_row.append(img)
                except Exception as e:
                    logger.warning(f"Skipping photo {p.get('id')}: {e}")
            if img_row:
                # 3 per row
                rows = [img_row[i:i+3] for i in range(0, len(img_row), 3)]
                for r in rows:
                    while len(r) < 3:
                        r.append("")
                    grid = Table([r], colWidths=[5.5*cm]*3)
                    grid.setStyle(TableStyle([
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 4),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ]))
                    story.append(grid)
        story.append(Spacer(1, 6))

    story.append(Spacer(1, 20))
    story.append(Paragraph("AI-suggested findings are labeled and require human confirmation. This report was generated by Inspectra.", small))

    doc.build(story)
    buf.seek(0)
    filename = f"inspectra_{insp.get('name','report').replace(' ', '_')}.pdf"
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

# --------------------------
# Sample seeding
# --------------------------
async def seed_sample_inspection(user_id: str, inspector_name: str):
    now = datetime.now(timezone.utc)
    sample = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "name": "Sample Inspection — 42 Willow Avenue",
        "address": "42 Willow Avenue, Fitzroy North VIC 3068",
        "inspection_type": "Routine",
        "inspection_date": now.date().isoformat(),
        "tenant_name": "Jordan Blake",
        "inspector_name": inspector_name,
        "status": "Draft",
        "rooms": [
            {
                "id": str(uuid.uuid4()),
                "name": "Living Room",
                "condition": "Good",
                "notes": "Freshly painted; minor scuffs near skirting.",
                "photos": [],
                "findings": [
                    {"id": str(uuid.uuid4()), "text": "Minor scuff marks on baseboard near door.", "source": "manual", "confirmed": True},
                ],
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Kitchen",
                "condition": "Fair",
                "notes": "Benchtops in good condition. Cabinet handle loose.",
                "photos": [],
                "findings": [],
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Bathroom",
                "condition": "Requires Attention",
                "notes": "Sealant around bathtub is degrading; recommend re-sealing.",
                "photos": [],
                "findings": [
                    {"id": str(uuid.uuid4()), "text": "Silicone sealant around bathtub is discoloured and cracking.", "source": "manual", "confirmed": True},
                ],
            },
        ],
        "created_at": now.isoformat(),
        "updated_at": now.isoformat(),
    }
    await db.inspections.insert_one(sample)

# --------------------------
# Startup
# --------------------------
@app.on_event("startup")
async def startup():
    try:
        init_storage()
        logger.info(f"Local object storage initialized at {STORAGE_DIR}")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")

# --------------------------
# CORS + include router
# --------------------------
app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/")
async def root():
    return {"service": "inspectra", "ok": True}
