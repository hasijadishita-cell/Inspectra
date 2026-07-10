# Inspectra — Product Requirements Document

## Original problem statement
Build a full-stack responsive web application called Inspectra, an AI-assisted property inspection platform for property managers, real estate agents, landlords, and professional inspectors. The purpose is to help inspectors complete property condition reports faster by organising properties, rooms, photos, notes, and AI-generated findings.

## Architecture
- **Backend**: FastAPI (`/app/backend/server.py`) + MongoDB (motor) — routes under `/api`
- **Frontend**: React 19 + React Router 7 + Tailwind + Shadcn UI
- **Auth**: JWT (7-day access token), bcrypt password hashing, httpOnly cookie + Authorization header
- **Photo storage**: Emergent Object Storage (`EMERGENT_LLM_KEY`), path `inspectra/uploads/{user_id}/{uuid}.{ext}`; served via `/api/photos/{id}?auth=<token>` (query-param auth required for `<img src>`)
- **PDF**: reportlab, server-generated at `/api/inspections/{id}/report.pdf?auth=<token>`
- **AI**: Mock endpoint `/api/ai/analyze` — deterministic sampling from a findings pool; frontend structure allows swap-in of Gemini 3 Flash / GPT-5.2 Vision later without frontend changes

## User personas
- Property Manager, Real Estate Agent, Landlord, Professional Inspector

## Core requirements (static)
- Email/password auth + protected routes + user isolation on all data
- Inspection CRUD (name, address, type, date, tenant, inspector, status)
- Rooms with photos, notes, condition (Good/Fair/Poor/Requires Attention), findings
- Mock AI findings that are editable, confirmable, removable — must display disclaimer
- Report preview + PDF export (only confirmed findings)
- Dashboard with stats (Total / Draft / In Progress / Completed) + recent list
- Left sidebar navigation (Dashboard, Inspections, New, Reports, Settings, Logout)
- Sample inspection seeded per-user on signup
- Responsive: desktop/tablet/mobile

## What's been implemented — 2026-02-10 (updated)
- ✅ JWT auth (register / login / me / logout) with bcrypt + whitespace-tolerant normalization
- ✅ **Sign in with Google** via Emergent-managed OAuth — hash-based `/app#session_id=` callback, `/api/auth/google/session` exchanges to our JWT, auto-links by email, seeds sample inspection on first sign-in
- ✅ Per-user sample inspection auto-seed on signup (email or Google)
- ✅ Inspections CRUD + stats aggregation
- ✅ Room management (add via suggestions or custom, condition, notes)
- ✅ Photo upload to Emergent Object Storage with MIME/size validation, per-photo captions, remove, cross-user access = 404
- ✅ Real Gemini 3 Flash (gemini-3-flash-preview) vision at /api/ai/analyze — returns findings + suggested_condition + summary; frontend surfaces an "Apply" toast to accept the condition
- ✅ Inspector AI Assistant chat (SSE streaming) at /api/ai/chat/* with per-user session/message persistence; optional per-inspection context grounding
- ✅ Editable/confirmable/removable findings (manual auto-confirmed; AI unconfirmed by default)
- ✅ Report preview page (only confirmed findings surface)
- ✅ Server-side PDF export via reportlab with embedded photos
- ✅ Dashboard, Inspections table, Reports, Settings, AI Assistant pages
- ✅ Sidebar layout + mobile bottom nav (6 items)
- ✅ Public landing/marketing page at `/` (hero, features, split showcase, how-it-works, testimonial, pricing, final CTA); authenticated users auto-redirect to `/app`
- ✅ 17/17 + 9/9 backend tests passing (iteration_1 & iteration_2)

## Prioritized backlog

### P1 (recommended next)
- Swap mock AI for real Gemini 3 Flash / GPT-5.2 Vision (endpoint contract already matches)
- Password reset flow (forgot-password + reset-password endpoints exist in playbook, not exposed yet)
- Client-side upload progress + drag-and-drop photo zones

### P2 (nice to have)
- Report sharing link (public read-only view of a report)
- Photo annotation (draw/circle on photos before AI analysis)
- Multi-tenant / team management
- Property library (reuse addresses/tenants across inspections)
- Rate limiting / brute-force lockout on `/auth/login`

## Next tasks
1. Wire real AI vision (Gemini 3 Flash) into `/api/ai/analyze` behind a feature flag
2. Add password reset UI
3. Add landing/marketing page for logged-out users (currently `/` redirects to `/app`)
