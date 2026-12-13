# AURA V2 — Live URLs & New Features Test Plan

> **V1 (Original Dec 6 Submission — Untouched):**
> - Guest PWA: https://aura-guest-sem5hyzlrq-el.a.run.app
> - Admin: https://aura-admin-sem5hyzlrq-el.a.run.app
> - Staff: https://aura-staff-web-sem5hyzlrq-el.a.run.app
> - KDS: https://aura-kds-sem5hyzlrq-el.a.run.app
> - Backend (`us-central1`): https://aura-backend-633286673637.us-central1.run.app

---

## V2 Live URLs & Demo Credentials

| App | V2 Live URL | Credentials / Access |
|---|---|---|
| **AURA Guest PWA (V2)** | https://aura-v2-guest-633286673637.asia-south1.run.app | **No login.** Click **"Launch Judge Demo (Room 304)"** (`?demo=1`) or scan a Room QR. |
| **AURA Admin (V2)** | https://aura-v2-admin-633286673637.asia-south1.run.app | **Email:** `admin@demo-hotel.com` · **Password:** `aura@2024`<br>**Public Docs:** Click **"About AURA & Docs"** right on the Login page (`/about`). |
| **AURA Staff (V2)** | https://aura-v2-staff-633286673637.asia-south1.run.app | **Priya Nair:** `9999999999` / `Aura@2024`<br>**Ravi Verma:** `9876543210` / `Aura@2024` |
| **AURA Kitchen KDS (V2)** | https://aura-v2-kds-633286673637.asia-south1.run.app | **No login required** (auto-authenticates). |
| **V2 Backend (`us-central1`)** | https://aura-v2-backend-633286673637.us-central1.run.app | Active voice + REST API |
| **V2 Backend (`asia-south1`)** | https://aura-v2-backend-633286673637.asia-south1.run.app | Regional mirror |

---

## End-to-End Test Plan (All 8 New V2 Features + Docs Portal)

### Test 1 — Public & Authenticated **About AURA & Docs** Portal
1. Open **AURA Admin (V2)** (`https://aura-v2-admin-633286673637.asia-south1.run.app`) **without logging in**.
2. Click **"About AURA & Docs"** below the Sign-In button → `/about` opens directly.
3. Verify:
   - Sticky scroll-spy nav pills (**About AURA**, **AURA Modules**, **Technical Details**, **Unit Economics**, **Build Journey & Demo**).
   - **The Opportunity** & **The AURA Solution** cards.
   - **Interactive Hotel ROI Estimator** sliders update `+12% F&B Uplift`, `Staff Time Saved`, `Net Monthly Gain`, and `ROI multiple`.
   - Floating bottom-right **"What's New: V1 vs V2"** button opens the comparison modal.
   - Dark/Light toggle and **"Back to Sign In"** button work cleanly.
4. Sign in (`admin@demo-hotel.com` / `aura@2024`) → verify **"About AURA & Docs"** button also appears at top-right of **Guest Requests** (Admin Home) and in the sidebar.

### Test 2 — **AuraCommand** (Admin AI Assistant)
1. On **AURA Admin (V2)**, click the floating purple sparkle button (bottom-right).
2. Ask: *"How many open requests do we have right now, and which staff are busy?"*
3. **Expected:** Conversational answer grounded in live Firestore `demo-hotel` data.

### Test 3 — **AI Photo / PDF Onboarding** (Menu, Services, Rooms, Staff)
1. Go to **Menu** (or **Services** / **Rooms** / **Staff**) in **AURA Admin (V2)**.
2. Click **"✦ AI Import"** and upload a photo or PDF of a printed menu (or staff roster / room sheet).
3. **Expected:**
   - Gemini Vision parses items into an editable preview table.
   - Edit or delete a row, click **Confirm Import** → items appear immediately in Firestore & UI (and imported Staff get Firebase Auth accounts).

### Test 4 — **Voice Bill Preview** (`get_bill_preview` — MCP Tool #13)
1. Open **AURA Guest PWA (V2)** → click **Launch Judge Demo (Room 304)**.
2. Place an order (e.g., *"Ek Paneer Tikka bhej do, confirm kar do"*).
3. Then ask Mira: **"What's my bill so far?"** (or *"Mera bill kitna hua?"*).
4. **Expected:**
   - Mira reads the itemized breakdown and total aloud.
   - A **Bill Preview** card appears in the Guest chat stream showing items + total `₹`.

### Test 5 — **Smart Inter-Department Routing & Filter Chips**
1. In **AURA Guest PWA (V2)**, ask for two different things, e.g. *"My AC is not cooling, and please send extra towels."*
2. Open **AURA Admin (V2) → Guest Requests**.
3. **Expected:**
   - AC ticket is tagged **`maintenance`** (assigned to Amit Kumar); towels ticket is tagged **`housekeeping`** (assigned to Priya Nair).
   - Click the **Department filter chips** (`All Depts`, `F&B`, `Housekeeping`, `Maintenance`, `Spa`, `Front Desk`, `Concierge`) to filter cleanly.

### Test 6 — **AI Shift Handover Brief** (AURA Staff)
1. Open **AURA Staff (V2)** (`9999999999` / `Aura@2024`).
2. Tap the **📋 Shift Handover** button in the top-right header.
3. **Expected:** Bottom-sheet modal opens with live stats pills (`Open`, `Resolved`, `Orders`), watch-room alerts, and a concise Gemini-generated supervisor handover brief.

### Test 7 — **Preventive Maintenance Pattern Alerts** (AURA Admin)
1. Raise **2+ maintenance tickets** mentioning the same keyword (e.g., *"AC not cooling"* twice in Room 304).
2. Refresh **AURA Admin (V2) → Guest Requests**.
3. **Expected:** Collapsible **"Preventive Maintenance"** banner appears above the stats row showing recurring issue alerts, severity badge, and Gemini's engineering recommendation.

### Test 8 — **Guest Session Sentiment Analysis** (AURA Admin → Guests)
1. Open **AURA Admin (V2) → Guests**.
2. Click **"✦ Analyze Sentiment"** on Room `304`.
3. **Expected:**
   - Gemini analyzes the room's orders/tickets and displays a **Positive / Neutral / Frustrated** badge + 1-line summary + any unresolved issues.
   - If any active session is tagged **Frustrated**, a highlighted red alert banner appears at the top.
