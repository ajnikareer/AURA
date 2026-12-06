# AURA — Zero-CAPEX Voice AI Hotel Concierge & Operations Suite

**AURA** is a zero-CAPEX, voice-first AI hospitality operating system powered by **Google Gemini 4 Live** (`models/gemini-4-live`), **Google Cloud Run**, and **Firebase**.

Guests scan a room QR code (no app install, no guest login) and speak naturally in English, Hindi, Hinglish, or regional Indic languages with **sub-500ms latency**. Behind one voice conversation, AURA's **12-tool MCP Server** splits compound requests in a single turn and syncs live across **Guest**, **Admin**, **Staff**, and **Kitchen (KDS)** apps—with dietary/allergen extraction, POS payload translation (**Petpooja / Square / Posist / Simphony**), and strict **Room-JWT isolation**.

---

## Live Prototype URLs & Demo Credentials

| App | Live URL | Access / Credentials |
|---|---|---|
| **Guest App (`AURA`)** | https://aura-guest-sem5hyzlrq-el.a.run.app | **No login required.** Click **Launch Judge Demo (Room 304)** (`?demo=1`, stateless), or scan any Room QR from `AURA Admin → Rooms`. |
| **AURA Admin** | https://aura-admin-sem5hyzlrq-el.a.run.app | **Email:** `admin@demo-hotel.com` · **Password:** `aura@2024` |
| **AURA Staff** | https://aura-staff-web-sem5hyzlrq-el.a.run.app | **Priya Nair** (Housekeeping): `9999999999` / `Aura@2024`<br>**Ravi Verma** (F&B): `9876543210` / `Aura@2024`<br>**Neha Kapoor** (Front Desk): `9876543211` / `Aura@2024`<br>**Amit Kumar** (Maintenance): `9876543212` / `Aura@2024`<br>**Chef Arjun** (Kitchen): `9876543213` / `Aura@2024` |
| **AURA Kitchen (KDS)** | https://aura-kds-sem5hyzlrq-el.a.run.app | **No login required** (auto-authenticates). |

---

## Architecture

```text
[1. Guest Mobile PWA (AURA)]
  QR / Room 304 JWT · 16kHz PCM Voice
           │ (1-Hop Direct WebSocket via Ephemeral Token)
           ▼
[2. Gemini 4 Live Edge (models/gemini-4-live)]
  Sub-500ms Audio · Indic Fluency · Multi-Intent Tool Calls
           │ (HTTPS POST /api/guest/tool + Room JWT)
           ▼
[3. AURA FastAPI + 12-Tool MCP Server (Cloud Run)]
  Menu Enrichment · Dietary Flags · Staff Auto-Assign · Non-Blocking POS
           │ (Real-Time Writes)
           ▼
[4. Cloud Firestore (Multi-Tenant DB + Security Rules)]
           │ (Live Listeners / Room-JWT API)
           ├──────────────────────┬──────────────────────┐
           ▼                      ▼                      ▼
   [AURA Admin]            [AURA Staff]          [AURA Kitchen (KDS)]
 Live Requests & SLA   Tasks & Room Dining     KOT + Dietary + POS JSON
```

---

## Core Engineering Highlights

- **Sub-500ms Voice via 1-Hop Direct Edge:** Cloud Run mints a single-use Gemini Ephemeral Token (`POST /api/guest/live-token`), allowing the browser to stream 16kHz PCM audio directly to `models/gemini-4-live` with `thinking_level: MINIMAL` and `silence_duration_ms: 200`.
- **Noisy-Environment Barge-In:** Hardware WebRTC `echoCancellation`, `noiseSuppression`, and `autoGainControl` paired with speaker-bleed gating and epoch-based cancellation (`turnEpochRef`) that halts playback and discards stale tool calls on `interrupted`.
- **12-Tool AURA MCP Server (`backend/mcp_server.py`):** `get_menu`, `place_order`, `get_my_status`, `get_spa_availability`, `book_spa`, `raise_housekeeping_ticket`, `book_concierge_service`, `set_dnd`, `get_hotel_info`, `request_checkout`, `emergency_escalate`, `remember_guest_name`.
- **Compound Multi-Intent Splitting & Dietary Fidelity:** One Hinglish utterance (*"Ek Paneer Tikka strictly Jain rakhna aur 2 extra towels bhej do"*) splits in a single turn into a Kitchen KOT order (with `JAIN` / `NO ONION NO GARLIC` badges), an F&B delivery task, and a Housekeeping ticket.
- **Non-Blocking POS Adapters (`backend/pos/`):** Async translation to **Petpooja (`/save_order`)**, **Square (`/v2/orders`)**, **Posist**, and **Simphony** schemas without adding latency to voice.
- **Strict Room-Token Isolation:** Signed `HS256` Room JWTs enforce `hotel_id` and `room_id` server-side across `/api/guest/live-token`, `/api/guest/tool`, and `/api/guest/requests`.

---

## Repository Structure

```text
AURA-V2/
├── apps/
│   ├── guest-pwa/     # AURA Guest Concierge PWA (React + Vite)
│   ├── admin-web/     # AURA Admin Console (React + Vite)
│   ├── staff-app/     # AURA Staff Mobile/Web App (Expo / React Native Web)
│   └── kds/           # AURA Kitchen Display System (React + Vite)
├── backend/
│   ├── main.py        # FastAPI entrypoint
│   ├── mcp_server.py  # 12-tool Hospitality MCP Server registry
│   ├── agents/        # Gemini Live configs & personas (base.py, guest.py)
│   ├── pos/           # Petpooja, Square, Posist, Simphony, Mock adapters
│   └── routers/       # guest_ws.py, auth.py, kds.py, staff.py, admin_*.py
├── firebase/          # Firestore security rules & seed scripts
└── SETUP.md           # Local development & deployment guide
```

---

## Local Development

See [SETUP.md](SETUP.md) for environment variables, Firebase configuration, and Cloud Run deployment instructions.

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend apps (guest-pwa / admin-web / kds)
cd apps/guest-pwa
npm install && npm run dev
```
