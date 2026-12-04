# AURA — Codebase Reference

**Autonomous AI Resort Concierge & In-Room Hospitality OS**  
Built for: Build with Google Gemini Hackathon (YourStory + Google Cloud + Hack2skill)  
Submission deadline: Dec 6, 2026

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Repo Structure](#3-repo-structure)
4. [Tech Stack](#4-tech-stack)
5. [How to Run Locally](#5-how-to-run-locally)
6. [Environment Variables](#6-environment-variables)
7. [App 1 — Guest PWA](#7-app-1--guest-pwa)
8. [App 2 — Admin Web](#8-app-2--admin-web)
9. [App 3 — Staff App](#9-app-3--staff-app)
10. [Backend — FastAPI](#10-backend--fastapi)
11. [Firestore Data Schema](#11-firestore-data-schema)
12. [AI Design — Gemini Live (Guest)](#12-ai-design--gemini-live-guest)
13. [AI Design — AURA Command (Admin)](#13-ai-design--aura-command-admin)
14. [Data Flow — End to End](#14-data-flow--end-to-end)
15. [White-label System](#15-white-label-system)
16. [Firebase Security Rules](#16-firebase-security-rules)
17. [Deployment](#17-deployment)

---

## 1. System Overview

AURA is a **multi-tenant B2B SaaS** platform for hotels. It has three user-facing apps:

| App | Who uses it | Technology | AI model |
|-----|-------------|-----------|----------|
| Guest PWA | Hotel guests (in-room) | React + Vite PWA | Gemini 2.5 Flash Live (audio WebSocket) |
| Admin Web | Hotel GMs / managers | React + Vite | Gemini 2.5 Flash text (REST) |
| Staff App | Housekeeping, dining staff | React Native (Expo) | None — FCM push notifications |

A single **FastAPI backend** on Google Cloud Run connects all three apps.

**Key innovations:**
- **Gemini Live audio** — guests speak naturally, no typing, AI responds with voice
- **Dynamic Content Zone** — the AI "shows" what it's talking about (menu cards, spa slots, order receipt)
- **AURA Command** — GM types natural language, AI runs operations (check-in, 86 menu items, staff broadcast)
- **White-label** — each hotel configures logo, colors, avatar, AI persona name — all stored in Firestore, applied instantly

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                          GUEST ROOM                             │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Guest PWA (React + Vite PWA)                           │   │
│  │  - Avatar + animated ring                               │   │
│  │  - Push-to-Talk microphone                              │   │
│  │  - Dynamic Content Zone (menu cards / spa / orders)     │   │
│  │  - Suggestion chips                                     │   │
│  └─────────────────┬───────────────────────────────────────┘   │
│                    │ WebSocket (PCM16 audio stream)             │
└────────────────────│────────────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────────────┐
│              FastAPI Backend (Google Cloud Run)                  │
│                                                                  │
│  /ws/guest          /api/admin/chat    /api/orders              │
│  ┌────────────┐    ┌──────────────┐   ┌────────────┐           │
│  │ Gemini     │    │ Gemini 2.5   │   │ Firestore  │           │
│  │ 2.5 Flash  │    │ Flash text   │   │ CRUD       │           │
│  │ Live proxy │    │ AURA Command │   │            │           │
│  └─────┬──────┘    └──────┬───────┘   └─────┬──────┘           │
│        │                  │                  │                   │
└────────│──────────────────│──────────────────│───────────────────┘
         │                  │                  │
         ▼                  │                  ▼
  Gemini Live API     ┌─────┴──────┐    Firebase Firestore
  (Google Cloud)      │ Admin Web  │    (real-time DB)
                      │ (React)    │         │
                      │            │         │ onSnapshot listeners
                      └────────────┘         │
                                             ▼
                                       Staff App (Expo)
                                       + FCM Push Notifications
```

---

## 3. Repo Structure

```
E:\AURA\
│
├── apps/
│   ├── guest-pwa/                  # React PWA for hotel guests
│   │   ├── src/
│   │   │   ├── App.jsx             # Root component, main layout
│   │   │   ├── App.module.css      # App shell CSS
│   │   │   ├── main.jsx            # React entry point
│   │   │   ├── components/
│   │   │   │   ├── AvatarFrame.jsx         # AI avatar with ring animation
│   │   │   │   ├── AvatarFrame.module.css
│   │   │   │   ├── DynamicContentZone.jsx  # Context-aware content area
│   │   │   │   ├── DynamicContentZone.module.css
│   │   │   │   ├── PTTButton.jsx           # Push-to-talk microphone button
│   │   │   │   └── PTTButton.module.css
│   │   │   ├── hooks/
│   │   │   │   ├── useGeminiLive.js        # WebSocket + audio hook
│   │   │   │   └── useHotelConfig.js       # Firestore hotel branding
│   │   │   ├── lib/
│   │   │   │   └── firebase.js             # Firebase init
│   │   │   └── styles/
│   │   │       └── globals.css             # Design tokens, global styles
│   │   ├── index.html
│   │   ├── vite.config.js
│   │   └── package.json
│   │
│   ├── admin-web/                  # React admin dashboard for GMs
│   │   ├── src/
│   │   │   ├── App.jsx             # Shell with sidebar + AURA Command panel
│   │   │   ├── App.module.css
│   │   │   ├── main.jsx
│   │   │   ├── components/
│   │   │   │   ├── AuraCommand.jsx         # AI chat panel (AURA Command)
│   │   │   │   └── AuraCommand.module.css
│   │   │   ├── pages/
│   │   │   │   ├── Dashboard.jsx           # Live stats, room grid, tickets
│   │   │   │   ├── Dashboard.module.css
│   │   │   │   ├── Settings.jsx            # White-label config
│   │   │   │   └── Settings.module.css
│   │   │   ├── hooks/
│   │   │   │   ├── useRealtime.js          # Firestore real-time hooks
│   │   │   │   └── useAuraCommand.js       # Admin AI chat hook
│   │   │   ├── lib/
│   │   │   │   └── firebase.js
│   │   │   └── styles/
│   │   │       └── globals.css
│   │   ├── index.html
│   │   ├── vite.config.js
│   │   └── package.json
│   │
│   └── staff-app/                  # React Native (Expo) for hotel staff
│       ├── src/
│       │   ├── screens/
│       │   │   ├── TicketFeed.jsx          # Real-time ticket list
│       │   │   └── TicketDetail.jsx        # Accept / escalate / resolve
│       │   ├── hooks/
│       │   │   └── usePushNotifications.js # FCM registration + handlers
│       │   └── lib/
│       │       └── firebase.js
│       ├── app.json                # Expo config
│       └── package.json
│
├── backend/                        # FastAPI (Python) — Google Cloud Run
│   ├── main.py                     # App init, CORS, router registration
│   ├── requirements.txt
│   └── routers/
│       ├── guest_ws.py             # WS /ws/guest — Gemini Live proxy
│       ├── admin_chat.py           # POST /api/admin/chat — AURA Command
│       ├── orders.py               # POST/GET /api/orders
│       ├── tickets.py              # GET/POST/PUT /api/tickets
│       └── hotels.py               # GET/PUT /api/hotel/{id}
│
├── firebase/
│   ├── firestore.rules             # Firestore security rules
│   └── seed_demo_hotel.js          # Seed demo data for local dev
│
├── .env.example                    # All env vars with descriptions
├── .gitignore
├── package.json                    # Monorepo root
└── CODEBASE.md                     # This file
```

---

## 4. Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Guest AI | **Gemini 2.5 Flash Live** | Native audio I/O, low latency, multilingual, Hinglish support |
| Admin AI | **Gemini 2.5 Flash** (text) | Faster, cheaper for text ops; function calling for tool execution |
| Guest PWA | **React 18 + Vite + PWA** | Installable on guest devices, no app store needed |
| Admin Web | **React 18 + Vite + React Router** | SPA, fast, component-based |
| Staff App | **Expo (React Native)** | iOS + Android from one codebase, FCM push built-in |
| Backend | **FastAPI (Python)** | Async WebSocket support, Google SDK compatibility |
| Database | **Firebase Firestore** | Real-time `onSnapshot` listeners, offline support, multi-tenant |
| Auth | **Firebase Auth** | JWT custom claims for `hotel_id` + `role` |
| Storage | **Firebase Storage** | Logo uploads, avatar photos/GIFs |
| Push | **Firebase Cloud Messaging (FCM)** | Staff push notifications |
| Hosting (backend) | **Google Cloud Run** | Scales to zero, WebSocket support, cheap |
| Hosting (PWA) | **Firebase Hosting** | CDN, SSL, `firebase.json` routing |

---

## 5. How to Run Locally

### Prerequisites
- Node.js 20+
- Python 3.11+
- Firebase project created
- Google Cloud project with Gemini API enabled
- `gcloud` CLI authenticated

### Step 1 — Copy env file
```bash
cp E:\AURA\.env.example E:\AURA\.env
# Fill in all values (see Section 6)
```

### Step 2 — Seed demo data
```bash
cd E:\AURA\firebase
node seed_demo_hotel.js
# Creates hotel "demo-hotel" with 20 rooms, 8 menu items, sample tickets
```

### Step 3 — Start Backend
```bash
cd E:\AURA\backend
pip install -r requirements.txt --break-system-packages
uvicorn main:app --reload --port 8000
# API: http://localhost:8000
# Docs: http://localhost:8000/docs
```

### Step 4 — Start Guest PWA
```bash
cd E:\AURA\apps\guest-pwa
npm install
npm run dev
# App: http://localhost:5173/?hotel=demo-hotel&room=304
```

### Step 5 — Start Admin Web
```bash
cd E:\AURA\apps\admin-web
npm install
npm run dev
# App: http://localhost:5174
```

### Step 6 — Start Staff App (Expo)
```bash
cd E:\AURA\apps\staff-app
npm install
npx expo start
# Scan QR with Expo Go on your phone
```

---

## 6. Environment Variables

### Backend (.env)
```
GOOGLE_API_KEY=                    # Gemini API key from Google AI Studio
GOOGLE_CLOUD_PROJECT=              # GCP project ID
GOOGLE_APPLICATION_CREDENTIALS=   # Path to service account JSON
```

### Guest PWA + Admin Web (apps/*/vite env — prefix VITE_)
```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_BACKEND_WS_URL=ws://localhost:8000
VITE_BACKEND_API_URL=http://localhost:8000
VITE_HOTEL_ID=demo-hotel            # Admin web only
```

### Staff App (Expo — prefix EXPO_PUBLIC_)
```
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_HOTEL_ID=demo-hotel
```

---

## 7. App 1 — Guest PWA

### Entry flow
1. URL params parsed: `?hotel=demo-hotel&room=304`
2. `useHotelConfig('demo-hotel')` loads branding from Firestore (hotel name, avatar, colors, logo)
3. CSS vars `--brand-primary` and `--brand-secondary` applied to `:root`
4. `useGeminiLive.connect()` opens WebSocket to `/ws/guest?hotel_id=demo-hotel&room=304`
5. Backend sends greeting trigger → Gemini responds with spoken greeting
6. App renders: status bar → hotel brand → avatar → transcript bubble → dynamic zone → chips → PTT

### Key components

#### `AvatarFrame.jsx`
Displays the AI concierge. Three states:
- `idle` — dim conic gradient ring, no animation
- `speaking` — teal conic gradient ring, `ring-spin` animation; SVG mouth-open animates `scaleY`
- `listening` — gold conic gradient ring; SVG mouth closed

Production swap: when `config.idlePhotoUrl` is set (hotel uploaded a real photo), the component renders `<img>` or `<video>` instead of the SVG placeholder. For the GIF/talking animation, it switches `src` to `config.speakingGifUrl` when `aiState === 'speaking'`.

#### `useGeminiLive.js`
Core WebSocket hook. Full flow:
```
PTT pressed
  → getUserMedia() → AudioContext at 16kHz → ScriptProcessor
  → onaudioprocess: float32 → int16 PCM → base64 → ws.send({type:'audio_chunk'})

PTT released
  → ws.send({type:'stop_listening'})
  → backend signals Gemini end-of-turn

Gemini responds
  → ws.onmessage {type:'audio_chunk'} → audioQueueRef → drainAudioQueue() → AudioContext.decodeAudioData → play
  → ws.onmessage {type:'transcript'} → setLastTranscript → bubble updates
  → ws.onmessage {type:'dynamic_content'} → setDynamicContent → zone re-renders
```

#### `DynamicContentZone.jsx`
Shows 6 different content types based on `content.type`:
| Type | Shown when | Contents |
|------|-----------|----------|
| `topics` | Idle/default | 3 quick-start cards (dining, spa, info) |
| `menu` | AI mentions food | Menu item cards with prices |
| `order_build` | Building an order | Order receipt filling in real-time |
| `spa_slots` | AI mentions spa | Date + time slot pills |
| `order_confirmed` | Order placed | Confirmation with ETA |
| `tracking` | Tracking order | 4-step progress tracker |

### PTT vs auto-listen
Push-to-talk was chosen over always-on listening because hotel rooms have ambient noise (TV, AC, music). PTT is intentional and more reliable for Gemini input quality.

---

## 8. App 2 — Admin Web

### Layout
```
┌─────────────────────────────────────────────────────────┐
│ Sidebar (220px)  │  Main content area  │  AURA Command  │
│  Logo            │  <Route>            │  Chat panel    │
│  Nav links       │                     │  (320px)       │
│  - Dashboard     │                     │                │
│  - Tickets       │                     │                │
│  - Menu          │                     │                │
│  - Settings      │                     │                │
│  [AURA Command]  │                     │                │
└─────────────────────────────────────────────────────────┘
```

### Dashboard.jsx
Real-time Firestore listeners via `useRealtime.js`:
- `useTickets(hotelId, 'open')` — open tickets sorted by time
- `useRooms(hotelId)` — all rooms with status
- `useOrders(hotelId)` — active (non-delivered) orders

Stats cards: occupancy %, open ticket count, active orders, today revenue.

Room grid: color-coded cells — teal=occupied, green=available, gold=checkout.

### AuraCommand.jsx
The admin AI chat panel. Uses `useAuraCommand.js`:
- Maintains Gemini-format conversation history for multi-turn context
- Calls `POST /api/admin/chat` on each message
- Shows a typed "tool executed" badge when AURA ran an operation (e.g., "Guest checked in")
- Quick action chips: "Morning briefing", "Show open tickets", etc.

### Settings.jsx (White-label)
- Hotel name edit
- Logo upload → Firebase Storage → Firestore URL update
- Avatar picker (Mira / Priya / Arjun / Leela)
- AI persona name (what guests call it — "Mira", "Coral", "Veda", etc.)
- Primary color picker (6 presets + custom)
- Accent color picker
- Theme toggle (dark / light / auto)
- Live mini-phone preview that updates as you change settings
- Save → `updateDoc` on `hotels/{hotelId}` → Guest PWA picks up change via `onSnapshot` in real-time

---

## 9. App 3 — Staff App

### React Native (Expo) with Expo Router

Two main screens:

#### TicketFeed.jsx
- Firestore `onSnapshot` on `hotels/{id}/tickets` where `status == 'open'`
- Sorted by `created_at` descending
- SLA breach banner: high-priority tickets older than 15 minutes show orange warning
- Each ticket card: icon, room number, description, priority badge, age
- Tap → TicketDetail screen

#### TicketDetail.jsx
- Full ticket view with order items (for room dining tickets)
- **Accept** → sets status to `in_progress`
- **Escalate** → sets status to `escalated`, priority to `high`
- **Mark Resolved** (after accept) → sets status to `closed`

#### Push Notifications (usePushNotifications.js)
When backend creates a ticket:
1. Backend writes to Firestore
2. Firebase Cloud Function (future) triggers FCM to all staff with matching `hotel_id`
3. Staff phone receives push notification
4. Tap → `TicketDetail` via Expo Router deep link

---

## 10. Backend — FastAPI

### `main.py`
- Initializes Firebase Admin SDK using `ApplicationDefault()` credentials
- Registers 5 routers
- CORS middleware (allow all origins — restrict in production)
- `/api/health` endpoint for Cloud Run health checks

### `routers/guest_ws.py` — The Core
Most important file in the backend. Full flow:

```python
@router.websocket('/ws/guest')
async def guest_websocket(ws, hotel_id, room):
    # 1. Load hotel config from Firestore
    config = await load_hotel_config(hotel_id)
    # 2. Build system prompt with hotel name, avatar name, amenities
    system_prompt = build_system_prompt(config, room)
    # 3. Connect to Gemini 2.5 Flash Live API
    async with genai.live.connect(model=LIVE_MODEL, config=live_config) as gemini:
        # 4. Send initial greeting trigger
        await gemini.send('[SESSION_START]', end_of_turn=True)
        # 5. Spawn task: forward Gemini audio → client
        asyncio.create_task(receive_from_gemini())
        # 6. Main loop: receive client audio → forward to Gemini
        while True:
            data = await ws.receive_text()
            if data.type == 'audio_chunk':
                await gemini.send(audio_data)
            elif data.type == 'stop_listening':
                await gemini.send('', end_of_turn=True)
```

Tool calls are intercepted mid-stream: when Gemini calls `place_order`, the backend writes to Firestore and returns the result back to Gemini, which then synthesizes the spoken response.

### `routers/admin_chat.py`
Stateless REST endpoint. Accepts conversation history from frontend, reconstructs `genai.ChatSession`, sends message, handles tool calls inline, returns final text response.

The 10 admin tools operate directly on Firestore:
`get_property_snapshot`, `get_active_tickets`, `check_in_guest`, `check_out_guest`, `toggle_menu_item`, `reassign_ticket`, `broadcast_to_staff`, `get_analytics`, `create_promotion`, `get_shift_summary`

---

## 11. Firestore Data Schema

```
hotels/
  {hotelId}/                          # Hotel config document
    hotel_name: string
    avatar_id: string                  # 'mira' | 'priya' | 'arjun' | 'leela'
    avatar_name: string                # Customisable: 'Mira', 'Coral', 'Veda'
    brand_color: string                # Hex, e.g. '#1EC8B0'
    accent_color: string               # Hex, e.g. '#C9956C'
    theme: string                      # 'dark' | 'light' | 'auto'
    logo_url: string | null
    idle_photo_url: string | null      # Real avatar headshot (production)
    speaking_gif_url: string | null    # Talking GIF/WebM (production)
    amenities: { pool, gym, spa, ... }
    menu_summary: string

    menu/
      {itemId}/
        name: string
        category: string               # starters | mains | desserts | beverages
        price: number                  # INR
        emoji: string
        description: string
        available: boolean             # false = "86'd"
        dietary: string[]              # ['veg', 'vegan', 'jain']

    orders/
      {orderId}/
        room_number: string
        items: [{item_id, name, quantity, price}]
        total: number
        status: string                 # received | preparing | on_the_way | delivered
        eta_minutes: number
        special_instructions: string
        created_at: Timestamp

    tickets/
      {ticketId}/
        type: string                   # room_dining | housekeeping | maintenance | checkout | complaint
        room_number: string
        description: string
        priority: string               # low | medium | high
        status: string                 # open | in_progress | escalated | closed
        assigned_to: string | null     # staff UID
        order_id: string | null        # for room_dining tickets
        created_at: Timestamp

    rooms/
      {roomNumber}/                    # document ID = room number string ('101')
        type: string                   # suite | deluxe | standard
        floor: number
        status: string                 # occupied | available | checkout | maintenance
        guest_name: string | null
        check_in: Timestamp | null
        check_out: Timestamp | null
        nights: number

    broadcasts/
      {id}/
        message: string
        priority: string
        created_at: Timestamp

    promotions/
      {id}/
        title: string
        description: string
        discount_pct: number
        valid_hours: number
        active: boolean
        created_at: Timestamp

staff/
  {staffId}/                          # Staff profile
    name: string
    hotel_id: string
    role: string                       # housekeeping | dining | reception | manager
    fcm_token: string                  # FCM push token
```

---

## 12. AI Design — Gemini Live (Guest)

**Model**: `gemini-2.5-flash-preview-native-audio-dialog`

**Voice**: `Aoede` (warm female) — configurable per hotel

**Audio format**: PCM16, 16kHz, mono (browser → backend → Gemini)

**Response modality**: AUDIO (Gemini speaks back; text transcript extracted from server_content)

### System prompt structure
```
You are {avatar_name}, the AI concierge at {hotel_name}.
IDENTITY: Warm, professional, voice-first (1–2 sentences max)
CAPABILITIES: Tools listed
HOTEL INFO: Amenities, menu summary
TOOL USAGE RULES: Confirm before order, show availability before spa booking
ABSOLUTE LIMITS: No price invention, no payment details
GREETING: "Namaste, welcome to {hotel_name}. I'm {avatar_name}…"
```

### Guest AI Tools (7)
| Tool | What it does |
|------|-------------|
| `get_menu` | Fetch menu items from Firestore by category |
| `place_order` | Create order + ticket in Firestore |
| `get_spa_availability` | Return available time slots for a date |
| `book_spa` | Write spa booking to Firestore |
| `raise_housekeeping_ticket` | Create service ticket |
| `get_hotel_info` | Return amenity info (pool hours, wifi, etc.) |
| `request_checkout` | Create checkout request ticket |

### Dynamic content signals
When Gemini's text mentions food/menus → backend sends `{type: 'menu'}` to PWA → `DynamicContentZone` renders menu cards.
When Gemini mentions spa → `{type: 'spa_slots'}`.
When order is placed → `{type: 'order_confirmed'}`.

---

## 13. AI Design — AURA Command (Admin)

**Model**: `gemini-2.5-flash` (text, REST)

**Persona**: Sharp, operational, data-driven. "Like a brilliant hotel operations analyst."

**Context injection**: Current date/time, GM's name, hotel name are injected into system prompt on every call.

**Conversation history**: Frontend maintains Gemini-format `[{role, parts}]` history array, sends it with each request. Backend reconstructs `ChatSession`. Max context: last 20 turns.

### Admin AI Tools (10)
| Tool | Operation |
|------|----------|
| `get_property_snapshot` | Live occupancy, ticket count, timestamp |
| `get_active_tickets` | Filter by status/priority |
| `check_in_guest` | Write room document, set status=occupied |
| `check_out_guest` | Set room status=checkout |
| `toggle_menu_item` | Set `available: true/false` on menu item |
| `reassign_ticket` | Update `assigned_to` field |
| `broadcast_to_staff` | Write to broadcasts collection |
| `get_analytics` | Return revenue/occupancy stats |
| `create_promotion` | Write promo document |
| `get_shift_summary` | Return shift stats |

### Hard stops (never execute without explicit confirmation)
- Checkout operations
- Staff broadcasts
- Bulk data changes

---

## 14. Data Flow — End to End

### Room dining order (full flow)
```
1. Guest opens PWA → useGeminiLive.connect() → WS /ws/guest
2. Backend loads hotel config → Gemini Live session starts
3. Gemini speaks greeting (audio) → PWA plays audio
4. Guest holds PTT → mic → PCM16 chunks → ws → Gemini
5. Guest says "Dal Makhani and naan please"
6. Guest releases PTT → ws stop_listening → Gemini processes
7. Gemini calls get_menu(category='mains') tool
8. Backend queries Firestore hotels/{id}/menu → returns items
9. Gemini confirms with guest: "Dal Makhani ₹420 and 2 Butters ₹140 — ₹560 total. Confirm?"
10. Backend detects menu mention → sends dynamic_content {type:'order_build'} to PWA
11. PWA DynamicContentZone renders order receipt
12. Guest says "Yes" → Gemini calls place_order({items:[...], total:560})
13. Backend writes to Firestore: orders/{id} + tickets/{id}
14. Firestore real-time → Staff App TicketFeed updates instantly
15. Staff sees "Room 304 — Dal Makhani ×1, Butter Naan ×2" → taps Accept
16. Ticket status → in_progress → Guest PWA tracking chip activates
17. Order delivered → staff marks resolved → guest sees "Delivered"
```

### Admin using AURA Command
```
1. GM types "Any SLA breaches?"
2. useAuraCommand.send() → POST /api/admin/chat
3. Backend: Gemini calls get_active_tickets({status:'open'})
4. Firestore returns tickets; Gemini checks created_at vs now
5. Response: "2 high-priority tickets over 15 min: Room 112 (AC issue, 22 min) and Room 108 (housekeeping, 18 min). Want me to reassign them?"
6. GM: "Yes, give them both to Suresh"
7. Gemini calls reassign_ticket for each
8. Backend writes assigned_to: 'suresh-uid' on both tickets
9. Staff App Ticket Feed updates for Suresh instantly
```

---

## 15. White-label System

Hotels configure everything via the Settings page in Admin Web.

### What's configurable
| Setting | Where it shows |
|---------|---------------|
| Hotel name | Guest PWA header, AI greeting, Admin console |
| Logo | Guest PWA header (replaces text name) |
| Primary color | Avatar ring (speaking), suggestion chips, CTAs |
| Accent color | Avatar ring (listening), gold elements |
| Theme | dark / light / auto — applied across all apps |
| Avatar style | Mira / Priya / Arjun / Leela (SVG placeholder or real photo) |
| AI persona name | Guest greeting ("I'm Mira"), chips, transcript |

### How it flows
```
Admin saves Settings
  → updateDoc(hotels/{id}, {...})
  
Guest PWA (useHotelConfig.js)
  → onSnapshot(hotels/{id})
  → setConfig(data)
  → document.documentElement.style.setProperty('--brand-primary', data.brandColor)
  → App re-renders with new colors instantly
```

No page refresh needed. CSS custom properties cascade immediately.

### Production avatar upload
Hotel uploads:
1. `idle.jpg` — professional headshot or AI-generated portrait
2. `speaking.gif` or `speaking.webm` — 3s looping talking animation
3. `listening.jpg` — attentive expression

Stored in Firebase Storage at `hotels/{hotelId}/avatar/`.
URLs saved to Firestore.
`AvatarFrame.jsx` swaps `src` based on `aiState`.

---

## 16. Firebase Security Rules

See `firebase/firestore.rules`.

Key rules:
- **Guests** can read hotel config and menu; can CREATE orders and tickets (not update/delete)
- **Staff** can read/update tickets, orders, rooms; must have matching `hotel_id` JWT claim
- **Admins/Owners** can write hotel config, promotions; must have matching `hotel_id` + role claim
- **Firebase Auth** custom claims: `{ hotel_id: 'demo-hotel', role: 'admin' | 'staff' | 'owner' }`

---

## 17. Deployment

### Backend → Google Cloud Run
```bash
cd E:\AURA\backend
gcloud builds submit --tag gcr.io/{PROJECT_ID}/aura-backend
gcloud run deploy aura-backend \
  --image gcr.io/{PROJECT_ID}/aura-backend \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GOOGLE_API_KEY=xxx,GOOGLE_CLOUD_PROJECT=xxx
```

### Guest PWA + Admin Web → Firebase Hosting
```bash
# Guest PWA
cd E:\AURA\apps\guest-pwa && npm run build
firebase deploy --only hosting:guest

# Admin Web
cd E:\AURA\apps\admin-web && npm run build
firebase deploy --only hosting:admin
```

### Staff App → Expo EAS Build
```bash
cd E:\AURA\apps\staff-app
eas build --platform android --profile preview
# Download APK → install on staff devices
```

### Environment variables in Cloud Run
All `VITE_*` variables baked into the build at `npm run build` time.
Backend env vars set via `--set-env-vars` or Secret Manager.

---

## Notes for Hackathon Demo

**Demo URL pattern**: `http://localhost:5173/?hotel=demo-hotel&room=304`

**Demo flow** (3 minutes):
1. Open guest PWA → AI greets with voice
2. Hold PTT → say "What's on the menu?" → menu cards appear in content zone
3. Say "Get me Dal Makhani and naan" → order receipt builds in real-time
4. Confirm order → ticket appears in Staff App instantly
5. Switch to Admin Web → "Morning briefing" in AURA Command
6. Admin: "What are today's SLA breaches?" → AURA lists them
7. Settings → change brand color → Guest PWA ring changes color live

**Key things to highlight for judges:**
- Gemini Live audio (not just text chat — real voice AI)
- Dynamic content zone (AI is visual, not just vocal)
- Real-time multi-app sync via Firestore
- White-label (one platform, infinite hotel brands)
- B2B SaaS model with strong unit economics (see aura_unit_economics.html)
