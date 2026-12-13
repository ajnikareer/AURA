# AURA — Zero-CAPEX Voice AI Hotel Concierge & Hospitality OS

**AURA** is a zero-CAPEX, voice-first hospitality operating system powered by **Google Gemini Live**, **Gemini Vision**, **Qloo Taste AI™**, **Google Cloud Run**, and **Cloud Firestore**.

Guests scan a room QR code on their own smartphone (no app install, no login) and speak naturally in English, Hindi, Hinglish, or regional Indic languages with **sub-500ms latency**. Behind a single conversation, AURA's **13-tool MCP Server** splits compound multi-intent requests across **Guest PWA**, **AURA Admin**, **AURA Staff**, and **AURA Kitchen (KDS)** in real time — with dietary/allergen fidelity, live **Petpooja / Square / Posist / Simphony** POS payload translation, **Qloo Taste AI™** cultural curation, and strict **Room-JWT isolation**.

> **Prototype Deck:** [AURA_Prototype_Deck.pdf](AURA_Prototype_Deck.pdf)

---

## Live Deployed Applications & Demo Credentials

| App | Live URL | Access / Credentials |
|---|---|---|
| **AURA Concierge (Guest PWA)** | https://aura-v2-guest-sem5hyzlrq-el.a.run.app | **No login required.** Tap **Launch Judge Demo (Room 304)** (`?demo=1`, stateless), or scan any Room QR from **AURA Admin → Rooms**. |
| **AURA Admin (Ops Console)** | https://aura-v2-admin-sem5hyzlrq-el.a.run.app | **Email:** `admin@demo-hotel.com` · **Password:** `aura@2024` |
| **AURA Staff (Mobile Runner)** | https://aura-v2-staff-sem5hyzlrq-el.a.run.app | **Priya Nair** (Housekeeping): `9999999999` / `Aura@2024`<br>**Ravi Verma** (F&B): `9876543210` / `Aura@2024`<br>**Neha Kapoor** (Front Desk): `9876543211` / `Aura@2024`<br>**Amit Kumar** (Maintenance): `9876543212` / `Aura@2024`<br>**Chef Arjun** (Kitchen): `9876543213` / `Aura@2024` |
| **AURA Kitchen (KDS)** | https://aura-v2-kds-sem5hyzlrq-el.a.run.app | **No login required** (auto-authenticates). Includes Live POS Switcher & Raw Payload Inspector. |
| **AURA Backend API & MCP** | https://aura-v2-backend-sem5hyzlrq-uc.a.run.app | FastAPI + 13-Tool MCP Registry (`GET /mcp/tools`, `GET /api/health`) |

---

## Testing Guide — Mobile QR & 60-Second Judge Flow

### Option A · Test on Mobile (Real QR Flow)
1. Open **AURA Admin** → **Rooms** and display or print any Room QR code.
2. Scan the QR with your smartphone camera to launch the room-locked Guest PWA.
3. Tap **Allow Microphone** and speak naturally in Hindi, Hinglish, or English.

### Option B · 60-Second Concurrent Judge Demo (Room 304)
1. Open **AURA Concierge (Guest PWA)** → tap **Launch Judge Demo (Room 304)** (`?demo=1` skips localStorage persistence so multiple judges can test simultaneously without session collisions).
2. Observe light-mode default and the live green **`⚡ <500ms`** TTFB latency pill.
3. **Strict Indic Language Lock:** Say *"Narayan, Hindi language"* — Mira locks both voice and chat transcription to Hindi across all turns.
4. **Multi-Intent + Confirmation Gate:** Say *"Ek Paneer Tikka, do extra towels, aur AC slow hai"* — Mira summarizes all 3 requests and waits for your explicit confirmation before creating any order/ticket.
5. **Dual-Mode Barge-In:** Tap the Voice Orb mid-sentence (or speak naturally) and say *"Ruko, Paneer Tikka do kar do"* — Mira cuts audio in `<1ms`, updates the total to `₹680`, and asks to confirm.
6. **Check Tabs & Live Ops:** Inspect **Requests** (top-right header), **Explore** (**Qloo Taste AI™** curated dining & city plan), and **Services** (1-tap *Ask Mira*), then watch **AURA Kitchen (KDS)** (including *Inspect Payload*), **AURA Staff**, and **AURA Admin** update live.

---

## Key Features Across All 4 Apps

### 1. AURA Concierge (Guest PWA)
- **Sub-500ms 1-Hop Voice & Live TTFB Pill:** Direct browser-to-Gemini WebSocket via ephemeral token with real-time prompt-to-first-audio telemetry.
- **Dual-Mode Barge-In:** Natural voice interruption (`START_SENSITIVITY_HIGH`, WebRTC `echoCancellation` + `noiseSuppression`, RMS bleed gate) plus **1-Tap Orb Barge-In** with `turnEpochRef` (`<1ms` audio cut & stale tool cancellation).
- **Strict Indic Language Lock:** Automatically locks to Hindi (Devanagari), Hinglish, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, or Punjabi across all turns and tool responses.
- **Confirmation Gate:** Never creates food orders or service tickets without summarizing all items/tasks (including mid-turn edits) and receiving explicit guest confirmation.
- **Explore Tab (Qloo Taste AI™):** Decoupled `GET /api/guest/qloo-curate` blends live room orders and dietary flags with Qloo Taste AI signals to curate local dining and evening city itineraries with **0ms voice latency impact**.
- **Services & Top-Header Requests:** Browse live hotel amenities with 1-tap *Ask Mira* booking and track orders/tickets in a 4-step live tracker.

### 2. AURA Admin (Ops Console)
- **Gemini Vision AI Onboarding:** 1-click photo/PDF import (`POST /api/admin/onboard-ai`) for **Menus, Services, Rooms (30+), and Staff**, alongside full manual CRUD and bulk printable Room QR codes.
- **Live Guest Requests & SLA Monitoring:** Real-time department filtering, staff assignment, and SLA breach tracking.
- **AURA Command & Ops Intelligence:** Natural-language AI ops assistant, **Preventive Maintenance Alerts**, **Session Sentiment**, and **Staff Auto-Provision** (Copy-for-WhatsApp credentials).

### 3. AURA Staff (Mobile Runner)
- **Synced Tasks & Room Dining Feeds:** Department-scoped Housekeeping, Maintenance, Concierge, and F&B delivery workflows.
- **2-Second AI Shift Handover Brief:** Gemini-generated shift summary for incoming runners.
- **Smart Multi-Task Auto-Status:** Automatically flips staff status back to `Available` when active tasks reach `0`.

### 4. AURA Kitchen (KDS)
- **Real-Time KOT Queue & SLA Timers:** Color-coded `Green → Yellow → Red` ticket aging and prominent dietary badges (`JAIN`, `NO ONION/GARLIC`, `VEGAN`, `LOW SPICE`).
- **Live POS Adapter Switcher & Raw Payload Inspector:** Non-blocking async translation to **Petpooja**, **Square**, **Posist**, and **Simphony** with side-by-side JSON inspection and Out-of-Stock (`86`) sync.

---

## Architecture

```text
[1. Guest Mobile PWA (AURA)]
  QR / Room 304 JWT · 16kHz PCM Voice · Explore (Qloo) & Services Tabs
           │ (1-Hop Direct WebSocket via Ephemeral Token)
           ▼
[2. Gemini Live Edge (1-Hop)]
  Sub-500ms TTFB · Strict Indic Lock · Multi-Intent · Confirmation Gate
           │ (HTTPS POST /api/guest/tool + Signed HS256 Room JWT)
           ▼
[3. AURA FastAPI + 13-Tool MCP Server + Vision AI + Qloo Taste AI™]
  Menu Enrichment · Dietary Flags · Staff Auto-Assign · Non-Blocking POS
           │ (Real-Time Writes)
           ▼
[4. Cloud Firestore (Multi-Tenant DB + Room-JWT Security Rules)]
           │ (Live Snapshot Listeners — Zero Polling)
           ├──────────────────────┬──────────────────────┐
           ▼                      ▼                      ▼
   [AURA Admin]            [AURA Staff]          [AURA Kitchen (KDS)]
 Live Requests & SLA   Tasks + AI Handover     KOT + Dietary + POS JSON
```

---

## Repository Structure

```text
AURA/
├── apps/
│   ├── guest-pwa/               # AURA Guest Concierge PWA (React + Vite)
│   ├── admin-web/               # AURA Admin Console (React + Vite)
│   ├── staff-app/               # AURA Staff Mobile/Web App (Expo / React Native Web)
│   └── kds/                     # AURA Kitchen Display System (React + Vite)
├── backend/
│   ├── main.py                  # FastAPI entrypoint
│   ├── mcp_server.py            # 13-tool Hospitality MCP Server registry
│   ├── agents/                  # Gemini Live configs & personas (base.py, guest.py, admin.py, kitchen.py)
│   ├── pos/                     # Petpooja, Square, Posist, Simphony, Mock adapters
│   └── routers/                 # guest_ws.py, qloo.py, onboarding.py, auth.py, kds.py, staff.py, admin_*.py
├── firebase/                    # Firestore security rules & seed scripts
├── samples/                     # Sample Menu, Services, Rooms & Staff images for Vision Onboarding
├── AURA_Prototype_Deck.pdf      # 8-slide Prototype & Architecture Deck
└── SETUP.md                     # Local development & deployment guide
```

---

## Local Development

See [SETUP.md](SETUP.md) for environment variables, Firebase configuration, and Cloud Run deployment instructions.

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend apps (guest-pwa / admin-web / kds / staff-app)
cd apps/guest-pwa
npm install && npm run dev
```
