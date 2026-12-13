# AURA V2 — New Features Implementation Summary
> Written for handoff to Gemini. Covers everything implemented in the hackathon resubmission sprint.
> Branch: (feature branch created by user). All changes are in `E:\AURA-V2`.

---

## Overview

8 new AI features were added across the backend (FastAPI) and all 4 frontends. Two bugs were found and fixed during the final audit. Code is ready to build and deploy.

---

## Feature 1 — P0.4: AuraCommand mounted in Admin Web

**What it does:** A floating purple sparkle FAB button (bottom-right, fixed) opens a 380×580px AI chat panel (AuraCommand) for hotel admins to manage operations via text or voice.

**Files changed:**
- `apps/admin-web/src/App.jsx` — imported `AuraCommand`, added `cmdOpen` state, FAB `<button>` and `{cmdOpen && <AuraCommand hotelId={HOTEL_ID} />}` panel. Both are inside the shell `<div>` (bug was fixed — they were outside, causing JSX parse error).
- `apps/admin-web/src/styles/globals.css` — added `@keyframes cmdSlideIn` animation.

**AuraCommand itself was already built** at `apps/admin-web/src/components/AuraCommand.jsx` and `useAuraCommand.js` — it was just not wired up. Backend is `POST /api/admin/chat` in `backend/routers/admin_chat.py` using `gemini-2.5-flash`.

---

## Feature 2 — P0.1: Bill Preview MCP Tool + Guest PWA Widget

**What it does:** Guest says "what's my bill?" → AURA calls `get_bill_preview` → fetches all orders + spa bookings for the room → reads total back naturally → shows an itemized widget in the Guest PWA chat.

**Files changed:**

**Backend:**
- `backend/mcp_server.py` — added 13th MCP tool definition: `get_bill_preview` with empty parameters (no args needed, room_id resolved from JWT).
- `backend/routers/guest_ws.py` — added handler in `execute_tool()` for `get_bill_preview`:
  - Queries `hotels/{hotel_id}/orders` and `hotels/{hotel_id}/spa_bookings` filtered by `room_id`
  - Builds itemized bill grouped by category
  - Returns `_widget: { type: 'bill_preview', bill: { room, items, total } }` in `dynamic_contents`
- `backend/agents/guest.py` — added rule: "If guest asks 'what's my bill?', 'how much have I spent?', 'kitna hua?' → call get_bill_preview"

**Frontend (Guest PWA):**
- `apps/guest-pwa/src/App.jsx` — added `'bill_preview'` to `WIDGET_TYPES` array
- `apps/guest-pwa/src/components/ChatWidget.jsx` — added `if (type === 'bill_preview') return <BillPreviewWidget bill={content.bill} />` and `BillPreviewWidget` component (itemized list by category, purple total)

---

## Feature 3 — P0.3: Smart Department Routing + Admin Filter Chips

**What it does:** Every ticket now carries a `department` field. Guest requests are auto-classified into F&B / Housekeeping / Maintenance / Spa / Front Desk / Concierge. Admin can filter the ticket feed by department using chip buttons.

**Files changed:**

**Backend — `backend/routers/guest_ws.py`:**
- `raise_housekeeping_ticket` — keyword-based department classification for `issue_type == 'other'` using 4 keyword arrays:
  ```
  MAINTENANCE_KW = ['ac', 'air condition', 'heater', 'plumbing', ...]
  CONCIERGE_KW   = ['taxi', 'cab', 'car', 'airport', ...]
  SECURITY_KW    = ['security', 'theft', 'stolen', 'noise', ...]
  FRONT_DESK_KW  = ['checkout', 'check out', 'bill', 'invoice', ...]
  ```
  Other issue_types map directly (housekeeping → 'housekeeping', maintenance → 'maintenance', etc.)
- `place_order` — adds `department: 'f&b'` to ticket
- `book_spa` — adds `department: 'spa'`, plus `room_id`, `service_name`, `price` fields (needed for bill preview)
- `book_concierge_service` — adds `department: 'concierge'`

**Frontend — `apps/admin-web/src/pages/GuestRequests.jsx`:**
- Added `deptFilter` state, `DEPT_FILTER_MAP`, department filter chips row (All Depts, F&B, Housekeeping, Maintenance, Spa, Front Desk, Concierge)
- Updated `filtered` useMemo to apply department filter
- Added `BACKEND_URL` constant at top (needed for maintenance alerts feature)

---

## Feature 4 — P0.2: PDF/Photo Onboarding via Gemini Vision

**What it does:** Admin uploads a photo or PDF of a menu, service list, room inventory, or staff roster → Gemini Vision (`gemini-2.5-flash`) extracts structured data → admin previews and edits items → one click commits to Firestore. For staff, Firebase Auth accounts are also provisioned.

**Files changed:**

**Backend:**
- `backend/routers/onboarding.py` — NEW FILE. Two endpoints:
  - `POST /api/admin/import-parse` — multipart form upload, sends file to Gemini with target-specific JSON schema prompts (menu/services/rooms/staff), returns `{ items: [...] }` for preview (no Firestore write yet)
  - `POST /api/admin/import-commit` — batch writes confirmed items to Firestore; for `target=staff`, also provisions Firebase Auth accounts
- `backend/main.py` — added `from routers import ... onboarding` and `app.include_router(onboarding.router, prefix='/api/admin')`

**Frontend:**
- `apps/admin-web/src/components/ImportModal.jsx` — NEW FILE. Reusable modal: upload → parsing → preview → committing → done phases, drag-and-drop, image preview, item editing/deletion before commit
- `apps/admin-web/src/pages/Menu.jsx` — imported ImportModal, added "✦ AI Import" button, renders `<ImportModal target="menu" />`
- `apps/admin-web/src/pages/Services.jsx` — same pattern, `target="services"`
- `apps/admin-web/src/pages/Rooms.jsx` — same, `target="rooms"`
- `apps/admin-web/src/pages/Staff.jsx` — same, `target="staff"`

---

## Feature 5 — P1.1: Shift Handover Brief (Staff App)

**What it does:** Staff supervisor taps 📋 button → Gemini generates a concise shift handover brief with 5 sections (Shift Summary, Urgent Items, Pending Work, Watch List, Handover Note). Stats pills show open/resolved/active-orders counts.

**Files changed:**

**Backend — `backend/routers/staff.py`:**
- Added `POST /handover-brief` (mounted as `/api/admin/handover-brief`):
  - Fetches all tickets + active orders from Firestore
  - Identifies "watch rooms" (rooms with 2+ open tickets)
  - Calls `gemini-2.5-flash` to generate a <200 word brief
  - Returns `{ success, generated_at, brief, stats: { open_tickets, resolved, active_orders, watch_rooms } }`
- Note: uses `import google.generativeai as genai` (the old SDK) + `genai.GenerativeModel('gemini-2.5-flash')` to match existing staff.py pattern

**Frontend — `apps/staff-app/src/screens/TicketFeed.jsx`:**
- Added `showHandover`, `handoverBrief`, `handoverLoading` states
- Added `fetchHandover()` async function calling `POST /api/admin/handover-brief`
- Added 📋 button in header (next to dark mode toggle)
- Added bottom-sheet modal: stats pills (Open/Resolved/Orders in colored chips), AI brief text, watch-rooms alert box

---

## Feature 6 — P1.3: Guest Session Sentiment Analysis

**What it does:** Admin clicks "✦ Analyze Sentiment" on a room's session → Gemini analyses all orders and tickets for that room → returns Positive / Neutral / Frustrated + summary + unresolved issues. Frustrated guests trigger a red alert banner.

**Files changed:**

**Backend — `backend/routers/guest_ws.py`:**
- Added `SessionSummaryRequest` Pydantic model: `{ hotel_id, room_id, session_id? }`
- Added `POST /api/guest/session-summary` endpoint:
  - Queries orders + tickets by session_id or room_id
  - Sends context to `gemini-2.5-flash` with JSON schema: `{ sentiment, summary, unresolved_issues }`
  - Persists result to `hotels/{hotel_id}/rooms/{room_id}/sessions/{session_id}` (merge)
  - Returns `{ success, room_id, session_id, sentiment, summary, unresolved_issues }`
- **Bug fixed:** Was using `GEMINI_API_KEY` env var — corrected to `GOOGLE_API_KEY` (matches all other Gemini calls in the file)

**Frontend — `apps/admin-web/src/pages/Guests.jsx`:**
- Added `BACKEND_URL` and `SENTIMENT_STYLES` constants, `SentimentBadge` component
- Added `analyzing` state, `analyzeSentiment(roomId, sessionId)` function
- In Stay History: "✦ Analyze Sentiment" button, sentiment badge on each session row, summary text, unresolved issues line
- Frustrated banner: shown when any active session has `sentiment === 'Frustrated'` — shows summary + unresolved issues

---

## Feature 7 — P1.2: Preventive Maintenance Detection

**What it does:** On page load, Admin's Guest Requests page fetches maintenance alerts. Gemini scans all maintenance tickets for recurring keyword patterns (AC, plumbing, electrical…) and rooms with 3+ different issues. Shows collapsible alert banner with severity badges and recommendations.

**Files changed:**

**Backend — `backend/routers/staff.py`:**
- Added `GET /maintenance-alerts` (mounted as `/api/admin/maintenance-alerts`):
  - Scans all tickets for maintenance keywords
  - Groups by keyword frequency + room
  - Generates `recurring_issue` alert if same keyword appears 2+ times
  - Generates `room_multiple_issues` alert if a room has 3+ issues
  - Calls Gemini for a 2-3 sentence AI insight summary
  - Returns `{ success, generated_at, total_maintenance_tickets, alerts: [...], ai_summary }`

**Frontend — `apps/admin-web/src/pages/GuestRequests.jsx`:**
- Added `maintAlerts`, `maintExpanded`, `maintLoading` states
- `useEffect` on mount fetches `GET /api/admin/maintenance-alerts`
- Collapsible blue "🔧 Preventive Maintenance — N alerts" banner above stats row
- Expanded view shows AI summary + per-alert cards (severity badge, description, recommendation)

---

## Feature 8 — P2.1: About AURA Page

**What it does:** A dedicated `/about` page in Admin Web showcasing AURA's architecture, all 4 apps with live URLs, 9 AI feature highlights, collapsible architecture diagram, and hackathon context.

**Files changed:**
- `apps/admin-web/src/pages/About.jsx` — NEW FILE. Full page with hero, AppCard grid (Guest PWA, Admin Web, Staff App, KDS), FeaturePill grid (9 features, New badges on all 6 new ones), collapsible `<pre>` architecture diagram, hackathon footer with GitHub + demo links.
- `apps/admin-web/src/App.jsx`:
  - `import About from './pages/About'`
  - `<Route path="/about" element={<About />} />` added
  - `{ to: '/about', label: 'About AURA', icon: <info-circle svg> }` added to `NAV_SECONDARY`
- `apps/admin-web/src/pages/Login.jsx` — added `<a href="/about">✦ About AURA</a>` link at bottom of card (note: since the About route is inside the authenticated shell, this link works as a visual cue but redirects to Login if not authenticated — could be moved outside auth wrapper if needed)

---

## Bugs Found & Fixed in Final Audit

### Bug 1 — App.jsx broken JSX structure (would have caused build failure)
The FAB `<button>` and `{cmdOpen && <AuraCommand>}` block were placed *outside* the shell `<div>`, after its closing tag. JSX requires a single root element — this would have caused Vite to fail entirely.

**Fix:** Moved both elements inside the shell `<div>`, before its closing tag. Removed orphan `</div>`.

### Bug 2 — Wrong Gemini API key env var in session-summary endpoint
`os.environ.get("GEMINI_API_KEY", "")` was used but that env var doesn't exist in Cloud Run. All other Gemini calls use `os.getenv('GOOGLE_API_KEY')`.

**Fix:** Changed to `os.environ.get("GOOGLE_API_KEY", "")`.

---

## Files Created (New)

| File | Purpose |
|------|---------|
| `backend/routers/onboarding.py` | AI photo/PDF import — parse + commit endpoints |
| `apps/admin-web/src/components/ImportModal.jsx` | Reusable AI import modal UI |
| `apps/admin-web/src/pages/About.jsx` | About AURA page |
| `DEPLOY_NOW.md` | Step-by-step build + gcloud deploy commands |

---

## Files Modified

| File | What Changed |
|------|-------------|
| `backend/main.py` | Added onboarding router import + mount |
| `backend/mcp_server.py` | Added `get_bill_preview` as 13th MCP tool |
| `backend/routers/guest_ws.py` | bill_preview handler, dept routing on 4 tools, `SessionSummaryRequest` + session-summary endpoint |
| `backend/routers/staff.py` | Handover brief endpoint, maintenance alerts endpoint |
| `backend/agents/guest.py` | Added bill preview instruction |
| `apps/admin-web/src/App.jsx` | AuraCommand FAB + panel, About import + route + nav |
| `apps/admin-web/src/styles/globals.css` | cmdSlideIn animation |
| `apps/admin-web/src/pages/GuestRequests.jsx` | BACKEND_URL, dept filter chips, maintenance alert banner |
| `apps/admin-web/src/pages/Guests.jsx` | BACKEND_URL, SentimentBadge, analyzeSentiment, frustrated banner |
| `apps/admin-web/src/pages/Login.jsx` | About link at bottom |
| `apps/admin-web/src/pages/Menu.jsx` | AI Import button + ImportModal |
| `apps/admin-web/src/pages/Services.jsx` | AI Import button + ImportModal |
| `apps/admin-web/src/pages/Rooms.jsx` | AI Import button + ImportModal |
| `apps/admin-web/src/pages/Staff.jsx` | AI Import button + ImportModal |
| `apps/guest-pwa/src/App.jsx` | Added `'bill_preview'` to WIDGET_TYPES |
| `apps/guest-pwa/src/components/ChatWidget.jsx` | BillPreviewWidget + bill_preview case |
| `apps/staff-app/src/screens/TicketFeed.jsx` | Handover brief state + fetchHandover + modal |

---

## Deployment Instructions

Runs must happen on the Windows host (not in Sandbox) because Rollup Linux native binaries are missing from node_modules. Full commands are in `DEPLOY_NOW.md`.

```
1. npm run build            → apps/admin-web
2. npm run build            → apps/guest-pwa
3. npm run build            → apps/kds
4. npm run build:web        → apps/staff-app
5. gcloud run deploy aura-backend       → us-central1 + asia-south1
6. gcloud run deploy aura-admin-web     → asia-south1
7. gcloud run deploy aura-guest-pwa     → asia-south1
8. gcloud run deploy aura-staff-web     → asia-south1
9. gcloud run deploy aura-kds          → asia-south1
10. git add -A && git commit -m "feat: 6 new AI features" && git push
```

---

## Critical Engineering Rules (do not break)

1. **Sub-500ms Guest Voice**: Keep `models/gemini-2.5-flash-live-preview` (or equivalent live model), Ephemeral Tokens, `thinking_level: MINIMAL`, `silence_duration_ms: 200`, synchronous `POST /api/guest/tool`
2. **Room-JWT Security**: Never trust `room_id` from LLM args. Always use `_resolve_room_identity(...)`. Keep `?demo=1` (Room 304) skipping `localStorage`
3. **Deployment**: Every frontend Dockerfile only does `COPY dist /usr/share/nginx/html`. Always `npm run build` locally BEFORE `gcloud run deploy --source`
4. **API Key**: All Gemini calls use `os.getenv('GOOGLE_API_KEY')` — not `GEMINI_API_KEY`, not `GOOGLE_GENAI_API_KEY`
5. **Firestore collections**: `hotels/{hotel_id}/tickets`, `orders`, `spa_bookings`, `staff`, `rooms`, `menu`, `services`
