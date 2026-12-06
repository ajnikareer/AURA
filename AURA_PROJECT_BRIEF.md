# AURA — AI-Powered Hospitality Operating System
### Project Brief · Hackathon Submission

---

## What Is AURA?

**AURA** (AI Universal Room Assistant) is a full-stack, voice-first hospitality operating system that replaces traditional hotel call centers, paper-based service workflows, and disconnected POS terminals — with a single AI layer powered by **Google Gemini 2.5 Flash Live**.

A guest opens a web app on their phone, says *"I'd like butter chicken and a Kingfisher, and can you book the spa for 6 PM?"* — and within seconds the food order is placed in the hotel's POS system, the kitchen display updates in real time, a spa appointment is confirmed, and the front desk sees everything on a live dashboard. No app download. No form filling. No hold music.

---

## The Problem We're Solving

Hotels operate on fragmented, legacy systems:
- Guests call the front desk (high wait times, human error, no tracking)
- Kitchen gets paper KOTs or siloed POS terminals
- Housekeeping and maintenance run on WhatsApp or verbal handoffs
- Front desk staff manually triage, assign, and follow up on every request
- Managers have zero real-time visibility into what's happening on the floor

The result: poor guest experience, slow service, over-staffed front desks, missed upsell opportunities, and chaotic shift handovers.

---

## Our Solution

AURA replaces this chaos with four tightly integrated apps that all talk to the same AI brain — Gemini Live.

```
Guest speaks → Mira (AI) understands → creates Firestore records
                                              ↓
            KDS updates (kitchen)      Admin sees live feed
            Staff app alerts           SLA timer starts
            Spa slot blocked           POS synced
```

The AI doesn't just take orders — it reasons about priority, tracks dietary requirements, confirms availability before committing, handles multi-turn negotiations, and routes each request to the right team automatically.

---

## The Four Apps

### 1. Guest PWA — Mira, the AI Concierge
**Who uses it:** Hotel guests, accessed via QR code in the room (no install required)

**URL format:** `https://guest.aura.hotel?hotel=<id>&room=101&token=<jwt>`

#### How it works
- Opens to a beautiful single-screen app with animated wave visualizer and a greeting
- **Gemini Live WebSocket connects automatically** on app load — no button press needed
- Guest simply speaks. Mira listens continuously, responds in natural voice using Gemini 2.5 Flash Native Audio
- After Mira finishes speaking, the app auto-restarts listening — true conversational flow
- If the guest prefers text: tap any **suggestion chip** (Order food / Book spa / Extra towels / Late checkout / Arrange a cab)

#### Implemented Features
- **Voice-first AI concierge** — Gemini 2.5 Flash Live, bi-directional audio over WebSocket
- **Auto-listen loop** — Mira speaks, mic restarts automatically; no PTT button
- **WaveVisualizer** — 4-state canvas animation (idle, connecting, listening, speaking) with multi-layered sine waves and smooth amplitude blending
- **Suggestion chips** — 5 pre-built quick actions sent as text to Gemini when tapped
- **Services screen** — full hotel services list with Book/Order/Ask actions (separate tab)
- **Requests screen** — live tracking of all submitted orders, housekeeping, and spa bookings
- **WelcomeScreen** — first-visit onboarding with guest name capture, stored in localStorage as a session
- **Session management** — room + guest name persisted, sessionId stamped on all Firestore writes for multi-stay history
- **Dark / Light mode** — full theme toggle, persisted across sessions
- **Responsive PWA layout** — fills phone screen on mobile; shows as a phone card on desktop with dynamic island notch
- **Order tracking** — real-time Firestore listener shows live status updates (received → preparing → ready → delivered)
- **Dynamic content zone** — AI tool calls surface rich cards (order confirmation, spa booking confirmation)

#### AI Tools Mira Can Use
| Tool | What it does |
|---|---|
| `get_menu` | Fetches live menu from Firestore (respects out-of-stock flags set by kitchen) |
| `place_order` | Creates order in Firestore + pushes to POS adapter; dietary badges go to KDS |
| `get_spa_availability` | Checks real slots from `spa_bookings` collection |
| `book_spa` | Blocks the slot in Firestore, creates a ticket |
| `raise_housekeeping_ticket` | Creates a prioritized ticket in `tickets` collection |
| `get_hotel_info` | Returns amenity hours, WiFi, parking, checkout policy from hotel config |
| `request_checkout` | Initiates checkout flow, notifies front desk |
| `emergency_escalate` | High-priority alert for urgent situations |

---

### 2. Admin Web — Management Console
**Who uses it:** Hotel managers and front-desk supervisors

#### Implemented Features

**Guest Requests (unified control center)**
- Real-time Firestore feed merging tickets + orders into a single chronological view
- **SLA breach detection** — high-priority tickets older than 15 min that aren't closed get a red glow + "SLA BREACH" tag
- **Filter bar** — All / Open / In-Progress / Closed / SLA Breach
- **Search** — live search across guest name, room number, description
- **Stats row** — Open, In Progress, SLA Breach count, Avg Response Time (all live-calculated)
- **AI-assigned indicator** — if the AI backend has routed the request to a staff member, it shows as a read-only badge on the card (admin observes, AI acts)
- 30-second auto-tick for live age and SLA recalculation without page refresh

**Staff on Shift panel (sidebar)**
- Live Firestore listener on `hotels/{id}/staff`
- Shows all staff with `shift_active: true` (or all staff as fallback)
- Color-coded department avatars: Housekeeping (green) / F&B (amber) / Maintenance (blue) / Concierge (purple)
- Free / Busy status pill per staff member
- Scrollable, max 6 visible at a time

**Rooms (Inventory Setup)**
- Add Room Categories (suite, deluxe, standard) with features array, max occupancy, base rate
- Add individual rooms linked to categories
- **QR code generation** per room (encodes the guest PWA URL with hotel + room params)
- Print All QR Codes — batch print-ready layout
- Collapsible category sections with feature tags

**Menu Management**
- Add/edit/delete menu items with categories, prices, images
- Mark items as out-of-stock (86'd) — AI immediately refuses that item on the next guest order
- Dietary tags (Jain, Vegan, Gluten-Free, Halal) stored and shown as badges on KDS

**Services**
- Configure available hotel services (spa, pool, gym, laundry, concierge)
- Opening hours, descriptions — Mira reads these dynamically from Firestore

**Staff Management**
- Add staff with name, mobile, department, role
- **Auto-provisioning** — backend creates Firebase Auth user via firebase-admin SDK automatically
- Auto-generated password shown once in "View Credentials" modal
- Custom Firebase claims set for role-based access

**Analytics** — Request volume, response time trends, top request categories

**Hotel Profile** — Brand config, Mira's avatar name, hotel name, contact details

**Settings** — System-level config, POS provider selection

---

### 3. Staff App — Field Operations
**Who uses it:** Housekeeping, maintenance, F&B, concierge staff on the floor

#### Implemented Features
- **Login with mobile number** — staff log in with their phone number, backend maps to Firebase Auth internal email
- **Ticket Feed** — live feed of open and in-progress tickets assigned to this staff member's department
- **Order Feed** — live F&B orders for kitchen/serving staff
- **Ticket Detail** — full ticket view with guest info, room number, priority, description
- **Status updates** — staff mark tasks in-progress or done from their phone
- **Purple theme, light mode default** — clean, fast, field-optimized UI

---

### 4. KDS — Kitchen Display System
**Who uses it:** Kitchen staff, displayed on a tablet or wall-mounted screen

#### Implemented Features
- **3-column KOT card layout** — New / In Progress / Ready, with animated entry
- **Color-coded SLA timers** — Green (0–5 min) → Yellow (5–10 min) → Red (>10 min, with pulse)
- **Item-level checkbox bumping** — mark individual items as prepared; "Mark All Ready" button per ticket
- **Dietary badges** — Jain, Vegan, Gluten-Free, Halal, Low Spice shown prominently on each KOT
- **86 / Out-of-Stock button** — fires `POST /api/kds/webhook/item-oos` → Firestore updates `available: false` → Gemini AI reads updated menu on next guest order and **refuses the item in real time**
- **POS Payload Inspector drawer** — shows raw Petpooja JSON ↔ Square JSON for each order (demo/debugging)
- **Adapter switcher** — toggle between Mock / Petpooja / Square in the UI
- **Gemini Live Voice AI for kitchen** — say *"mark order 104 ready"*, *"86 dal makhani"*, *"what's pending?"* — the kitchen can be managed hands-free
- **WebSocket connection** — real-time order pushes from backend; no polling
- **Dark purple theme** — high contrast, optimized for kitchen lighting

---

## Backend — FastAPI + Gemini Live Proxy

**Tech:** Python 3.11 · FastAPI · Firebase Admin SDK · Google Gemini Python SDK · WebSockets

### Key Endpoints

| Method | Path | Purpose |
|---|---|---|
| `WS` | `/ws/guest` | Gemini Live audio proxy for guest PWA — the core AI pipeline |
| `WS` | `/ws/kds` | Live order push to KDS screens |
| `WS` | `/ws/kds-voice` | Gemini Live for kitchen voice commands |
| `WS` | `/ws/admin-voice` | Gemini Live for admin voice commands |
| `POST` | `/api/orders` | Create order → Firestore + POS adapter |
| `GET` | `/api/orders/{id}` | Order status polling / webhook target |
| `POST` | `/api/tickets` | Create service ticket |
| `PUT` | `/api/tickets/{id}` | Update ticket status |
| `GET` | `/api/hotel/{id}` | Hotel config (system prompt, menu, services) |
| `POST` | `/api/auth/room-token` | Issue signed JWT for room session |
| `POST` | `/api/admin/staff` | Create staff + Firebase Auth user |
| `POST` | `/api/kds/webhook/order-ready` | POS → AURA webhook (order status) |
| `POST` | `/api/kds/webhook/item-oos` | POS → AURA webhook (item 86'd) |

### Gemini Live Pipeline (the AI core)
1. Guest PWA opens WebSocket to `/ws/guest`
2. Backend loads hotel config from Firestore (menu, services, amenity hours, Mira's persona)
3. Builds a rich system prompt: hotel name, Mira's personality, full menu with dietary tags, available services, current guest name and room
4. Opens a **Gemini 2.5 Flash Live** session with tool declarations
5. Bidirectional audio: PWA → FastAPI → Gemini (audio in) / Gemini → FastAPI → PWA (audio out)
6. When Gemini calls a tool (e.g. `place_order`), backend executes it against Firestore + POS adapter and returns the result — Gemini continues the conversation
7. Latency instrumented end-to-end: T0 (user stops speaking) → T3 (first audio byte played back) = **TTFB reported to client**

### POS Adapter Layer
Pluggable adapters translate AURA's canonical order format to any POS:
- **MockAdapter** — always succeeds, generates realistic order IDs (demo/hackathon)
- **PetpoojaAdapter** — real Petpooja REST API integration
- **SquareAdapter** — Square Orders API
- **SimphonyAdapter** — Oracle Simphony (enterprise hotels)
- **PosistAdapter** — Posist POS

The active adapter is configured per hotel in Firestore under `hotels/{id}.pos_config.provider`.

### Security
- Room tokens are **signed JWTs** (Firebase custom tokens); `room_number` is always extracted from the verified token, never from URL params
- Security events logged to Firestore `hotels/{id}/security_logs`
- Firebase Auth for all admin and staff access

---

## End-to-End Flow: A Complete Guest Journey

```
1. Guest checks in → Front desk scans room QR code or shares link
   → Guest PWA opens in browser (no install)

2. Guest: "Hi, I'm hungry"
   → Mira (Gemini Live): "Welcome Amruta! Our chef's specials tonight are
     Butter Chicken and Paneer Tikka. What would you like?"

3. Guest: "Butter chicken, extra butter, and a Kingfisher. I'm Jain by the way."
   → Gemini calls get_menu() to verify availability
   → Gemini calls place_order() with:
      items: [{name: "Butter Chicken", modifiers: ["extra butter"]}, {name: "Kingfisher"}]
      special_instructions: "Strictly Jain — no onion, no garlic"
   → Backend writes to Firestore orders collection
   → Backend sends to POS via adapter
   → Mira confirms: "Perfect! Order placed. Estimated delivery: 25 minutes."

4. KDS screen in kitchen:
   → New KOT card appears with animated entry
   → "JAIN" badge prominently displayed in orange
   → "extra butter" modifier shown under item
   → SLA timer starts (green → yellow → red)
   → Chef marks items as ready, clicks "Mark All Ready"
   → Order status → "ready" → Firestore → Guest PWA shows update

5. Guest: "Also, can I get a Swedish massage tomorrow?"
   → Gemini calls get_spa_availability(date: "tomorrow")
   → Returns available slots: 10 AM, 2 PM, 6 PM
   → Mira: "I have 10 AM, 2 PM, and 6 PM available. Which works for you?"
   → Guest: "6 PM"
   → Gemini calls book_spa(treatment: "Swedish Massage", date: tomorrow, time: "6:00 PM")
   → Writes to Firestore spa_bookings + creates ticket
   → Admin Guest Requests feed updates in real time

6. Guest: "The AC isn't working properly"
   → Gemini calls raise_housekeeping_ticket(
        issue_type: "maintenance",
        description: "AC not cooling properly",
        priority: "high"
      )
   → Ticket created in Firestore with high priority
   → Admin dashboard shows ticket with SLA timer
   → Staff App alerts maintenance team
   → AI backend auto-assigns to available maintenance staff

7. Next morning — Manager opens Admin Web:
   → Guest Requests feed shows all overnight activity
   → Staff on Shift panel shows who's on duty
   → SLA breach alerts for any unresolved high-priority tickets
   → Analytics shows avg response time, request categories
```

---

## Technology Stack

| Layer | Technology |
|---|---|
| **AI Model** | Google Gemini 2.5 Flash Live (Native Audio) |
| **AI SDK** | `google-genai` Python SDK |
| **Backend** | FastAPI (Python 3.11) on Google Cloud Run |
| **Database** | Cloud Firestore (real-time, multi-collection) |
| **Auth** | Firebase Authentication (JWT room tokens + Firebase Auth for staff/admin) |
| **Guest PWA** | React 18 + Vite, CSS Modules, deployed to Firebase Hosting |
| **Admin Web** | React 18 + Vite + React Router, Firebase Hosting |
| **KDS** | React 18 + Vite, Firebase Hosting |
| **Staff App** | React 18 + Vite, Firebase Hosting |
| **WebSocket** | FastAPI native WebSocket + asyncio |
| **POS Integration** | Petpooja, Square, Oracle Simphony, Posist, Mock |
| **Audio Pipeline** | PCM 16kHz → Gemini Live → PCM 24kHz → WebAudio API |
| **Deployment** | Firebase Hosting (4 apps) + Cloud Run (backend) |

---

## What Makes This Different

### 1. Real Gemini Live — Not a Chatbot
This is not a text chatbot wrapped in a voice UI. We use Gemini 2.5 Flash's **native audio capabilities** — Gemini receives raw PCM audio and outputs raw PCM audio. The AI understands tone, pacing, and context at the audio level. The result is natural, low-latency conversation with Mira's voice (Aoede — warm, 5-star hotel feel).

### 2. Tool-Calling, Not Scripted Flows
Mira doesn't follow a decision tree. She **reasons** about what the guest needs and calls the right tool at the right time. If a guest says *"I'm diabetic, what can I safely order?"* — Mira reads the menu, filters by dietary suitability, and recommends accordingly. No scripts, no FAQs.

### 3. Real-Time Bi-Directional Data Sync
Every AI action — orders, tickets, bookings — lands in Firestore instantly. The KDS, Admin dashboard, and Staff app all update in real time via Firestore listeners. There is no polling, no manual refresh. The hotel operates on a single source of truth.

### 4. Dietary Intelligence End-to-End
Dietary requirements spoken by the guest (Jain, vegan, gluten-free, halal, low spice) travel from Mira's understanding → special_instructions on the order → parsed badges on the KDS card → seen by the chef. No information loss in the chain.

### 5. AI-Managed Operations — Zero Manual Assignment
When Mira raises a housekeeping ticket, it doesn't sit in a queue waiting for a manager to assign it. The AI backend routes it to the right department automatically based on ticket type, sets priority based on context, and the Staff App shows it to the right person immediately.

### 6. POS Agnosticism
Most hotel voice AI demos work in isolation. AURA actually talks to real POS systems. The adapter layer means a property on Petpooja in India and a property on Square in the US both get the same Mira experience — the AI is POS-agnostic.

---

## End Goal — What We're Building Toward

**The hackathon prototype demonstrates the complete loop.** The long-term product vision:

1. **Multi-property SaaS** — One AURA account for hotel chains. Admin console spans all properties. Cross-property analytics, standardized Mira persona.

2. **PMS Integration** — Pull check-in/check-out dates, guest preferences, loyalty tier from the Property Management System (Oracle OPERA, Mews, Cloudbeds). Mira knows the guest before they speak.

3. **Proactive AI** — Mira doesn't wait to be asked. 30 minutes before checkout: *"Good morning! Your checkout is at 12. Would you like to extend, or shall I arrange a cab for the airport?"*

4. **Revenue Intelligence** — Mira tracks upsell conversion rates. Managers see which services convert best by time of day, guest type, and season. The AI optimizes its own upsell sequencing.

5. **Full POS Bi-Directionality** — Live menu sync from POS (not manual entry), loyalty point redemption through voice, split-bill handling.

6. **Hardware Integrations** — Smart lock access via voice for late check-in, in-room IoT (AC, lights, curtains) controlled through Mira.

7. **Multilingual** — Gemini Live's native multilingual support means Mira can switch languages mid-conversation. Indian market: Hindi, Tamil, Marathi, Bengali — all natively.

---

## Hackathon Judges — What to Look For

### Technical Depth
- **Real Gemini Live API** — not simulated. Live bidirectional audio WebSocket, full tool-calling pipeline, barge-in support, latency instrumentation (TTFB measured end-to-end)
- **Four production-quality apps** — not wireframes. Deployed React apps with real Firestore integration, real-time listeners, and actual CSS — ready to open in a browser
- **POS adapter abstraction** — demonstrates real-world architecture thinking, not just a demo

### Business Viability
- **Clear customer** — mid-to-large hotels / chains, specifically ones with high walk-in F&B traffic or resort-style properties where guest service is a differentiator
- **Monetization** — SaaS subscription per property (₹15,000–₹40,000/month depending on tier) + transaction fee on AI-placed orders (0.5–1%)
- **Defensible** — the data moat (guest preferences, upsell patterns, POS integrations) makes switching costs high

### Product Thinking
- **Guest experience first** — no app download, no form, no learning curve. QR code → voice → done
- **Operator experience** — the Admin dashboard and Staff app are as polished as the guest-facing product. AI takes the busywork; humans see outcomes
- **The right features removed** — no manual assign/escalate buttons in Admin. That's intentional. The AI owns ops so humans focus on hospitality

### Innovation
- **Dietary intelligence through the full stack** — spoken dietary requirement → kitchen badge → chef action is a genuinely novel data flow
- **KDS voice control** — kitchen staff can manage the display hands-free, mid-service
- **SLA breach detection** — real-time, client-side SLA clock with visual alert escalation
- **86 → AI refusal loop** — when a kitchen marks an item out-of-stock, Mira refuses that item on the next guest's order. Bidirectional POS awareness through AI.

---

## Repository Structure

```
AURA-V2/
├── apps/
│   ├── guest-pwa/          # Mira — Guest Voice AI Concierge (React PWA)
│   ├── admin-web/          # Management Console (React)
│   ├── staff-app/          # Staff Field App (React)
│   └── kds/                # Kitchen Display System (React)
├── backend/
│   ├── main.py             # FastAPI app entrypoint
│   ├── routers/
│   │   ├── guest_ws.py     # Gemini Live proxy — the AI core
│   │   ├── admin_chat.py   # Admin text AI (AURA Command)
│   │   ├── auth.py         # Room JWT + Firebase Auth
│   │   ├── orders.py       # Order creation + POS dispatch
│   │   ├── tickets.py      # Service ticket CRUD
│   │   ├── hotels.py       # Hotel config API
│   │   ├── staff.py        # Staff auto-provisioning
│   │   ├── kds.py          # KDS WebSocket + webhooks
│   │   └── kds_voice.py    # Kitchen Gemini Live
│   ├── agents/
│   │   └── guest.py        # Mira agent definition (persona, tools, model config)
│   └── pos/
│       ├── factory.py      # POS adapter selector
│       ├── mock.py         # Always-on demo adapter
│       ├── petpooja.py     # Petpooja REST integration
│       ├── square.py       # Square Orders API
│       ├── simphony.py     # Oracle Simphony
│       └── posist.py       # Posist
├── shared/                 # Shared types and utilities
└── AURA_PROJECT_BRIEF.md  # This document
```

---

## Demo Script (5-minute pitch)

1. **Show guest QR code scan** → PWA opens, Mira greets guest by name
2. **Voice order** → "Butter chicken and a beer, I'm Jain" → KDS card appears instantly with JAIN badge
3. **Kitchen marks ready** → Guest PWA shows "Order Ready" notification
4. **86 an item** → Kitchen marks Paneer Tikka OOS → Ask Mira for it → she refuses it politely
5. **Spa booking** → Guest asks for Swedish massage → Mira checks slots → books it → Admin sees ticket
6. **Show Admin dashboard** → Live Guest Requests feed with SLA timers, Staff on Shift panel
7. **Show KDS voice** → Say "What's pending?" → Gemini responds with active orders
8. **Show Staff app** → Ticket appears for the maintenance team

**Total time: under 4 minutes if demo is prepped.**

---

*Built with Google Gemini 2.5 Flash Live · Firebase · FastAPI · React*
*AURA V2 — Hackathon Build · December 2025*
