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
    password: str = Field(min_length=6)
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
    email = payload.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": email,
        "name": payload.name,
        "password_hash": hash_password(payload.password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    # Seed one sample inspection for the new user
    await seed_sample_inspection(user_id, payload.name)
    token = create_access_token(user_id, email)
    set_auth_cookie(response, token)
    return {"id": user_id, "email": email, "name": payload.name, "token": token}

@api_router.post("/auth/login")
async def login(payload: LoginInput, response: Response):
    email = payload.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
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
    return {"id": user["id"], "email": user["email"], "name": user["name"]}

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
# Mock AI analysis
# --------------------------
MOCK_FINDINGS_POOL = [
    "Minor paint scuff visible on wall.",
    "Possible water staining near ceiling.",
    "Carpet appears worn in high-traffic areas.",
    "No obvious damage detected.",
    "Baseboard shows minor chipping.",
    "Light fixture appears loose or off-centre.",
    "Window seal appears degraded.",
    "Small crack visible in tile grout.",
    "Door hinge shows signs of wear.",
    "Surface dust/debris — cleaning recommended.",
]

class AnalyzeInput(BaseModel):
    photo_ids: List[str] = []
    room_name: Optional[str] = None

@api_router.post("/ai/analyze")
async def analyze_photos(payload: AnalyzeInput, user: dict = Depends(get_current_user)):
    # Deterministic mock: pick 2-4 findings based on photo count / hash
    import random
    seed_str = "|".join(payload.photo_ids) + (payload.room_name or "")
    rng = random.Random(seed_str or "default")
    count = max(2, min(4, len(payload.photo_ids) + 1))
    picks = rng.sample(MOCK_FINDINGS_POOL, count)
    findings = [
        {
            "id": str(uuid.uuid4()),
            "text": p,
            "source": "ai",
            "confirmed": False,
        }
        for p in picks
    ]
    return {
        "findings": findings,
        "disclaimer": "AI findings are suggestions only and require human confirmation before inclusion in the final report.",
    }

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
