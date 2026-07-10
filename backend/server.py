from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import uuid
import logging
import bcrypt
import jwt
import requests
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal
from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, UploadFile, File, Query, Header
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image as RLImage, PageBreak

# Gemini via Emergent Integrations
from emergentintegrations.llm.chat import (
    LlmChat,
    UserMessage,
    ImageContent,
    TextDelta,
    StreamDone,
)
import base64
import json
import re

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# --------------------------
# Config
# --------------------------
MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"
APP_NAME = os.environ.get('APP_NAME', 'inspectra')
EMERGENT_KEY = os.environ.get('EMERGENT_LLM_KEY')
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Inspectra API")
api_router = APIRouter(prefix="/api")

# --------------------------
# Storage helper
# --------------------------
storage_key = None

def init_storage():
    global storage_key
    if storage_key:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    resp.raise_for_status()
    return resp.json()

def get_object(path: str) -> tuple:
    key = init_storage()
    resp = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key},
        timeout=60,
    )
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")

# --------------------------
# Auth helpers
# --------------------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))

def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("_id", None)
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# --------------------------
# Models
# --------------------------
class RegisterInput(BaseModel):
    email: EmailStr
    password: str
    name: str = Field(min_length=1)

class LoginInput(BaseModel):
    email: EmailStr
    password: str

class UserPublic(BaseModel):
    id: str
    email: str
    name: str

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
# Auth endpoints
# --------------------------
def set_auth_cookie(response: Response, token: str):
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=7 * 24 * 3600,
        path="/",
    )

@api_router.post("/auth/register")
async def register(payload: RegisterInput, response: Response):
    email = (payload.email or "").strip().lower()
    password = (payload.password or "").strip()
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    name = (payload.name or "").strip()
    if not email or not name:
        raise HTTPException(status_code=400, detail="Email and name are required")
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": email,
        "name": name,
        "password_hash": hash_password(password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    # Seed one sample inspection for the new user
    await seed_sample_inspection(user_id, name)
    token = create_access_token(user_id, email)
    set_auth_cookie(response, token)
    return {"id": user_id, "email": email, "name": name, "token": token}

@api_router.post("/auth/login")
async def login(payload: LoginInput, response: Response):
    email = (payload.email or "").strip().lower()
    password = (payload.password or "").strip()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash") or not verify_password(password, user["password_hash"]):
        logger.info(f"Login failed for email={email!r} (user_found={bool(user)}, has_password={bool(user and user.get('password_hash'))})")
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    set_auth_cookie(response, token)
    return {"id": user["id"], "email": user["email"], "name": user["name"], "token": token}

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"], "name": user["name"], "picture": user.get("picture")}

# --------------------------
# Emergent Google Auth: exchange session_id → our JWT
# --------------------------
EMERGENT_SESSION_DATA_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

class GoogleSessionInput(BaseModel):
    session_id: str

@api_router.post("/auth/google/session")
async def google_session(payload: GoogleSessionInput, response: Response):
    session_id = (payload.session_id or "").strip()
    if not session_id:
        raise HTTPException(status_code=400, detail="Missing session_id")
    try:
        r = requests.get(
            EMERGENT_SESSION_DATA_URL,
            headers={"X-Session-ID": session_id},
            timeout=15,
        )
    except Exception as e:
        logger.error(f"Emergent session-data request failed: {e}")
        raise HTTPException(status_code=502, detail="Google auth service unavailable")
    if r.status_code != 200:
        logger.warning(f"Emergent session-data non-200: {r.status_code} body={r.text[:200]}")
        raise HTTPException(status_code=401, detail="Invalid or expired Google session")
    data = r.json() or {}
    email = (data.get("email") or "").strip().lower()
    name = (data.get("name") or "").strip() or (email.split("@")[0] if email else "User")
    picture = data.get("picture") or None
    if not email:
        raise HTTPException(status_code=502, detail="Google account did not return an email")

    existing = await db.users.find_one({"email": email})
    if existing:
        user_id = existing["id"]
        # Update picture / provider metadata if not set
        updates = {}
        if picture and existing.get("picture") != picture:
            updates["picture"] = picture
        if not existing.get("auth_provider"):
            updates["auth_provider"] = "google" if not existing.get("password_hash") else "password+google"
        elif "google" not in existing.get("auth_provider", ""):
            updates["auth_provider"] = existing["auth_provider"] + "+google"
        if updates:
            await db.users.update_one({"id": user_id}, {"$set": updates})
        user_name = existing.get("name") or name
    else:
        user_id = str(uuid.uuid4())
        await db.users.insert_one({
            "id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "password_hash": None,
            "auth_provider": "google",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        # Seed one sample inspection for the new user (same as email/password register)
        await seed_sample_inspection(user_id, name)
        user_name = name

    token = create_access_token(user_id, email)
    set_auth_cookie(response, token)
    return {"id": user_id, "email": email, "name": user_name, "picture": picture, "token": token}

# --------------------------
# Inspections CRUD
# --------------------------
@api_router.get("/inspections")
async def list_inspections(user: dict = Depends(get_current_user)):
    items = await db.inspections.find({"user_id": user["id"]}, {"_id": 0}).sort("updated_at", -1).to_list(500)
    return items

@api_router.get("/inspections/stats")
async def inspection_stats(user: dict = Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": user["id"]}},
        {"$group": {"_id": "$status", "count": {"$sum": 1}}},
    ]
    counts = {"Draft": 0, "In Progress": 0, "Completed": 0}
    async for row in db.inspections.aggregate(pipeline):
        if row["_id"] in counts:
            counts[row["_id"]] = row["count"]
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

@api_router.get("/photos/{photo_id}")
async def get_photo(photo_id: str, request: Request, auth: Optional[str] = Query(None)):
    # Allow token via query param for <img src>
    token = request.cookies.get("access_token")
    if not token and auth:
        token = auth
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload["sub"]
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    photo = await db.photos.find_one({"id": photo_id, "user_id": user_id, "is_deleted": False})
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
# AI: Gemini 3 Flash vision analysis + chat
# --------------------------
GEMINI_MODEL = "gemini-3-flash-preview"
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
    if not EMERGENT_KEY:
        raise HTTPException(status_code=500, detail="AI key not configured")
    session_id = f"vision-{uuid.uuid4()}"
    chat = LlmChat(
        api_key=EMERGENT_KEY,
        session_id=session_id,
        system_message=VISION_SYSTEM_PROMPT,
    ).with_model("gemini", GEMINI_MODEL)
    prompt = (
        f"Room/area: {room_name or 'Unspecified'}. "
        f"Analyse the {len(image_bytes_list)} attached photo(s) and return the JSON."
    )
    files = [ImageContent(image_base64=base64.b64encode(b).decode("ascii")) for b in image_bytes_list]
    collected = []
    try:
        async for ev in chat.stream_message(UserMessage(text=prompt, file_contents=files)):
            if isinstance(ev, TextDelta):
                collected.append(ev.content)
            elif isinstance(ev, StreamDone):
                break
    except Exception as e:
        logger.error(f"Gemini vision error: {e}")
        raise HTTPException(status_code=502, detail="AI analysis failed. Please try again.")
    parsed = _extract_json("".join(collected))
    findings = parsed.get("findings") or []
    if not isinstance(findings, list):
        findings = []
    findings = [str(f).strip() for f in findings if str(f).strip()][:6]
    cond = parsed.get("suggested_condition")
    if cond not in CONDITION_VALUES:
        cond = None
    summary = str(parsed.get("summary") or "").strip()
    if not findings:
        findings = ["No obvious damage detected."]
        cond = cond or "Good"
    return {"findings": findings, "suggested_condition": cond, "summary": summary}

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

    # Build a fresh Gemini chat and replay history + optional inspection context
    chat = LlmChat(
        api_key=EMERGENT_KEY,
        session_id=session_id,
        system_message=CHAT_SYSTEM_PROMPT,
    ).with_model("gemini", GEMINI_MODEL)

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
        collected = []
        try:
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    collected.append(ev.content)
                    # SSE data line — escape newlines
                    safe = ev.content.replace("\r", "").replace("\n", "\\n")
                    yield f"event: token\ndata: {safe}\n\n"
                elif isinstance(ev, StreamDone):
                    break
        except Exception as e:
            logger.error(f"Chat stream error: {e}")
            yield f"event: error\ndata: {str(e)[:200]}\n\n"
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
    # Support token via query param since <a href download> can't send headers
    token = request.cookies.get("access_token")
    if not token and auth:
        token = auth
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload["sub"]
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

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
    await db.users.create_index("email", unique=True)
    await db.inspections.create_index([("user_id", 1), ("updated_at", -1)])
    await db.photos.create_index([("user_id", 1), ("id", 1)])
    await db.chat_sessions.create_index([("user_id", 1), ("updated_at", -1)])
    await db.chat_messages.create_index([("session_id", 1), ("created_at", 1)])
    try:
        init_storage()
        logger.info("Object storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")

@app.on_event("shutdown")
async def shutdown():
    client.close()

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

@api_router.get("/")
async def root():
    return {"service": "inspectra", "ok": True}
