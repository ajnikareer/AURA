# AURA — Complete Setup Guide
## For Antigravity / Deployment Team

> **AURA** is an AI-powered hospitality OS. Four apps: Guest PWA, Admin Web, Staff App, and KDS (Kitchen Display). Backend on Cloud Run. Everything real-time via Firestore.

---

## Architecture Overview

```
Guest PWA (Firebase Hosting: aura-guest)
  │
  ├── Gemini Live Audio ──► Cloud Run Backend ──► Firestore (Firebase)
  │   (WebSocket, PCM 24kHz)       │
  │                                ├── POS adapter (Mock / Petpooja / Square)
  │                                └── Tool calls: order, ticket, spa, info
  │
  └── Firebase Auth (room JWT token)

Admin Web (Firebase Hosting: aura-admin)
  └── AURA Command Voice AI ──► /ws/admin-voice (Cloud Run)

Staff App (Firebase Hosting: aura-staff-web)
  └── Real-time Firestore listener → ticket feed

KDS (Firebase Hosting: aura-kds)
  └── Real-time Firestore + KDS Voice AI ──► /ws/kds-voice (Cloud Run)
```

---

## Pre-requisites

| Tool | Version | Install |
|------|---------|---------|
| Node.js | ≥ 18 | https://nodejs.org |
| npm | ≥ 9 | bundled with Node |
| Python | ≥ 3.11 | https://python.org |
| Docker | latest | https://docker.com |
| gcloud CLI | latest | `curl https://sdk.cloud.google.com \| bash` |
| Firebase CLI | latest | `npm install -g firebase-tools` |

Authenticate both CLIs before running deploy:
```bash
gcloud auth login
gcloud auth configure-docker
firebase login
```

---

## Step 1 — Create Firebase Project

1. Go to https://console.firebase.google.com → **Add project**
2. Name it (e.g. `aura-hackathon`) — **note the Project ID**
3. Enable **Google Analytics** (optional)
4. Under **Build → Firestore Database** → Create database → Start in **production mode** → choose region (recommend `asia-south1`)
5. Under **Build → Authentication** → Get started → Enable **Email/Password** provider
6. Under **Build → Storage** → Get started → Start in production mode (same region)
7. Under **Project Settings → Your apps** → Add a **Web app** → register it → copy the Firebase config object:

```js
// You'll need these values:
const firebaseConfig = {
  apiKey: "...",          // → VITE_FIREBASE_API_KEY
  authDomain: "...",
  projectId: "...",       // → FB_PROJECT
  storageBucket: "...",
  messagingSenderId: "...", // → VITE_FIREBASE_MESSAGING_SENDER_ID
  appId: "..."            // → VITE_FIREBASE_APP_ID
}
```

---

## Step 2 — Get Gemini API Key

1. Go to https://aistudio.google.com/app/apikey
2. Click **Create API key**
3. Select your GCP project
4. Copy the key → `GEMINI_KEY`

---

## Step 3 — Create Firebase Hosting Sites

The app uses 4 separate Firebase Hosting targets. Create them in Firebase console:

1. Go to **Build → Hosting** → **Add another site**
2. Create these 4 sites:
   - `aura-guest`
   - `aura-admin`
   - `aura-staff-web`
   - `aura-kds`

> Site names must be globally unique. If `aura-guest` is taken, use `aura-guest-yourname` and update `.firebaserc` accordingly.

---

## Step 4 — Enable Cloud Run API

```bash
gcloud config set project YOUR_GCP_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

---

## Step 5 — Run the Deploy Script

The `deploy.sh` script handles everything end-to-end. Run it from the repo root:

```bash
cd /path/to/AURA-V2
chmod +x deploy.sh
./deploy.sh
```

It will prompt for:

```
Enter your GCP Project ID:              aura-hackathon
Enter your Gemini API Key:              AIza...
Enter your Firebase Project ID:         aura-hackathon
Enter your VITE_FIREBASE_API_KEY:       AIza...
Enter your VITE_FIREBASE_APP_ID:        1:123...:web:abc...
Enter your VITE_FIREBASE_MESSAGING_SENDER_ID:  123456789
GCP Region [asia-south1]:              [press Enter for default]
```

The script will:
1. Patch `.firebaserc` with your project ID
2. Enable GCP APIs
3. Build and deploy the Python backend to Cloud Run
4. Write `.env.production` files for all 4 frontend apps
5. Build all 4 frontend apps
6. Deploy Firestore rules + indexes
7. Deploy all 4 apps to Firebase Hosting
8. Run the seed script to create demo hotel data + Firebase Auth users

At the end, you'll see the live URLs:
```
Backend:    https://aura-backend-xxx-uc.a.run.app
Guest PWA:  https://aura-guest.web.app?hotel=demo-hotel&room=304
Admin Web:  https://aura-admin.web.app
Staff App:  https://aura-staff-web.web.app
KDS:        https://aura-kds.web.app?hotel_id=demo-hotel
```

---

## Step 6 — Verify the Deployment

### 6a. Check Backend Health
```bash
curl https://YOUR_CLOUD_RUN_URL/health
# Expected: {"status": "ok", "version": "1.0"}
```

### 6b. Check Firestore Data
1. Firebase Console → Firestore → Browse data
2. You should see: `hotels/demo-hotel` document with menu, rooms, tickets, services

### 6c. Test Guest PWA
1. Open: `https://aura-guest.web.app?hotel=demo-hotel&room=304`
2. Hold the PTT button → say "What's the WiFi password?"
3. Aura should respond with the WiFi details

### 6d. Test Admin Login
1. Open: `https://aura-admin.web.app`
2. Login: `admin@demo-hotel.com` / `aura@2024`
3. Dashboard should show live tickets and room grid

### 6e. Test Staff Login
1. Open: `https://aura-staff-web.web.app`
2. Login: `staff@demo-hotel.com` / `aura@2024`
3. Or tap **⚡ Demo Login (Hackathon)** button

### 6f. Test KDS
1. Open: `https://aura-kds.web.app?hotel_id=demo-hotel`
2. Login: `kitchen@demo-hotel.com` / `aura@2024`
3. Place a food order from Guest PWA — ticket should appear in KDS

---

## Demo User Credentials

| App | Email | Password | Role |
|-----|-------|----------|------|
| Admin Web | admin@demo-hotel.com | aura@2024 | admin |
| Staff App | staff@demo-hotel.com | aura@2024 | staff |
| KDS | kitchen@demo-hotel.com | aura@2024 | kitchen |

---

## Demo Hotel Pre-configured Data

The seed script creates the following for `demo-hotel`:

**Hotel:** The Leela Palace (AI persona: Mira)

**Menu (8 items):**
- Dal Makhani, Butter Naan, Paneer Tikka, Chicken Biryani
- Masala Chai, Gulab Jamun, Club Sandwich, Fresh Lime Soda

**Services (pre-configured for guest AI):**
- WiFi: `LeelaPalace_Guest` / `welcome2024`
- Pool: 6am–10pm, heated, towels provided
- Gym: 24 hours, B1 level, personal trainer available
- Restaurant: Grand Dining, 7am–11pm, Indian + Continental
- Spa: Leela Spa, 9am–9pm, booking required
- Checkout: 12pm standard, 2pm late checkout available
- Parking: Complimentary valet, EV charging
- Room Service: 7am–11:30pm
- Bar: Sunset Lounge, 5pm–1am

**Rooms:** 20 rooms (101–120), mix of Standard, Deluxe, Suite

**Sample Tickets:** 4 open tickets across 3 departments

---

## Demo Flow (End-to-End Test)

**Flow 1 — Guest orders food (60 seconds)**
1. Open Guest PWA with room=304
2. Hold PTT → "I'd like Dal Makhani and two butter naans. Keep it Jain please"
3. Aura confirms order, mentions Jain preparation
4. Open Staff App → ticket appears with Jain badge
5. Open KDS → KOT shows with 🟢 Jain dietary badge

**Flow 2 — Guest asks about services**
1. Guest PWA, hold PTT → "What's the WiFi password?"
2. Aura: "The WiFi network is LeelaPalace_Guest, password is welcome2024"
3. Try: "When does the pool close?" → "What time is checkout?"

**Flow 3 — Admin AURA Command**
1. Admin Web → AURA Command panel (always visible, right side)
2. Type: "How many tickets are open right now?"
3. Switch to voice (🎙 button) → hold PTT → ask "Any SLA breaches?"

**Flow 4 — Multi-intent dispatch**
1. Guest PWA, hold PTT → "My AC is making noise, send extra towels, and I'd like a Masala Chai"
2. Watch 3 separate tickets appear: Maintenance + Housekeeping + Room Dining

---

## Troubleshooting

### "Loading settings…" in Admin Web
The Settings page loads from Firestore. If it hangs:
1. Check if `demo-hotel` document exists in Firestore
2. Run the seed script again: `cd firebase && node seed_demo_hotel.js`
3. Check browser console for Firestore permission errors
4. Verify `VITE_HOTEL_ID=demo-hotel` is in `apps/admin-web/.env.production`

### PTT "Hold to Speak" not working
Most common cause: `VITE_BACKEND_WS_URL` is not set, so the client tries `ws://localhost:8000`.
1. Check the connection status dot in Guest PWA status bar (green = connected, red = disconnected)
2. Verify `.env.production` has `VITE_BACKEND_WS_URL=wss://YOUR_CLOUD_RUN_URL`
3. Rebuild and redeploy after fixing: `npm run build` then `firebase deploy --only hosting`

### Staff App login fails
1. Verify Firebase Auth users exist: Firebase Console → Authentication → Users
2. If missing, re-run seed: `node firebase/seed_demo_hotel.js`
3. Try the **⚡ Demo Login** button in the Staff App login screen

### KDS WebSocket blank / no orders appearing
1. Verify `VITE_BACKEND_WS_URL` is set in `apps/kds/.env.production`
2. Cloud Run backend must allow unauthenticated access
3. Check browser console for CORS or WebSocket errors

### Firestore permission denied
If browser gets "Missing or insufficient permissions":
1. Firebase Console → Firestore → Rules
2. Verify the rules from `firebase/firestore.rules` are deployed
3. Run: `firebase deploy --only firestore:rules`

### Cloud Run build fails
1. Ensure Docker is running: `docker ps`
2. Ensure gcloud is authenticated: `gcloud auth list`
3. Check `backend/requirements.txt` has all dependencies
4. View build logs: `gcloud builds list --limit=5`

---

## Manual Seed (without deploy.sh)

If you need to re-seed or seed separately:

```bash
cd firebase

# Install firebase-admin
npm install firebase-admin

# Set your credentials
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/serviceAccount.json"
# OR for GCP environments:
export GOOGLE_CLOUD_PROJECT="your-project-id"

# Run seed
node seed_demo_hotel.js
```

To get a service account key:
Firebase Console → Project Settings → Service accounts → Generate new private key

---

## Environment Variables Reference

### Backend (Cloud Run)
| Variable | Value |
|----------|-------|
| `GOOGLE_API_KEY` | Your Gemini API key |
| `GOOGLE_CLOUD_PROJECT` | GCP project ID |

### Guest PWA (`apps/guest-pwa/.env.production`)
| Variable | Value |
|----------|-------|
| `VITE_BACKEND_WS_URL` | `wss://YOUR_CLOUD_RUN_URL` |
| `VITE_BACKEND_API_URL` | `https://YOUR_CLOUD_RUN_URL` |
| `VITE_FIREBASE_API_KEY` | Firebase API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `PROJECT.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | `PROJECT.appspot.com` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID |
| `VITE_FIREBASE_APP_ID` | App ID |

### Admin Web (`apps/admin-web/.env.production`)
| Variable | Value |
|----------|-------|
| `VITE_BACKEND_API_URL` | `https://YOUR_CLOUD_RUN_URL` |
| `VITE_HOTEL_ID` | `demo-hotel` |
| `VITE_GUEST_PWA_URL` | `https://aura-guest.web.app` |
| `VITE_FIREBASE_*` | (same Firebase keys as above) |

### KDS (`apps/kds/.env.production`)
| Variable | Value |
|----------|-------|
| `VITE_BACKEND_URL` | `https://YOUR_CLOUD_RUN_URL` |
| `VITE_BACKEND_WS_URL` | `wss://YOUR_CLOUD_RUN_URL` |
| `VITE_HOTEL_ID` | `demo-hotel` |
| `VITE_GEMINI_API_KEY` | Gemini API key |
| `VITE_FIREBASE_*` | (same Firebase keys as above) |

---

## Repository Structure

```
AURA-V2/
├── backend/                    # FastAPI backend (Python 3.11)
│   ├── main.py                 # App entrypoint, router registration
│   ├── agents/                 # Isolated AI agent definitions
│   │   ├── base.py             # AgentDefinition base class
│   │   ├── guest.py            # Guest agent (GUEST_AGENT)
│   │   ├── admin.py            # Admin agent (ADMIN_AGENT)
│   │   └── kitchen.py          # Kitchen agent (KITCHEN_AGENT)
│   ├── routers/
│   │   ├── guest_ws.py         # /ws/guest — Gemini Live for guests
│   │   ├── admin_voice.py      # /ws/admin-voice — Gemini Live for admin
│   │   ├── kds_ws.py           # /ws/kds-voice — Gemini Live for kitchen
│   │   └── pos.py              # POS adapter REST endpoints
│   ├── pos/                    # POS adapter pattern
│   │   ├── base.py             # POSAdapter abstract class
│   │   ├── mock.py             # Mock adapter (default)
│   │   ├── petpooja.py         # Petpooja adapter
│   │   └── factory.py          # get_pos_adapter() factory
│   ├── Dockerfile
│   └── requirements.txt
│
├── apps/
│   ├── guest-pwa/              # Vite + React PWA
│   │   └── src/
│   │       ├── App.jsx         # Main app: PTT, cart, status bar, latency
│   │       ├── hooks/
│   │       │   └── useGeminiLive.js  # Gemini Live audio hook
│   │       └── styles/globals.css    # Light/dark theme variables
│   │
│   ├── admin-web/              # Vite + React admin dashboard
│   │   └── src/
│   │       ├── App.jsx         # Sidebar nav + AURA Command always visible
│   │       ├── pages/
│   │       │   ├── Dashboard.jsx
│   │       │   ├── Tickets.jsx
│   │       │   ├── Menu.jsx
│   │       │   ├── Guests.jsx
│   │       │   └── Settings.jsx  # Branding + services + POS config
│   │       └── components/
│   │           └── AuraCommand.jsx  # Voice + text AI command panel
│   │
│   ├── staff-app/              # Expo / React Native (web target)
│   │   └── src/
│   │       └── screens/
│   │           ├── Login.jsx   # With ⚡ Demo Login button
│   │           └── Dashboard.jsx
│   │
│   └── kds/                    # Vite + React kitchen display
│       └── src/
│           └── App.jsx         # KOT display + voice AI + dietary badges
│
├── firebase/
│   ├── firestore.rules         # Security rules for all collections
│   ├── firestore.indexes.json  # Composite indexes
│   └── seed_demo_hotel.js      # Creates demo hotel + 3 Firebase Auth users
│
├── firebase.json               # 4 hosting targets config
├── .firebaserc                 # Project + target mappings
└── deploy.sh                   # Full end-to-end deployment script
```

---

## Key Technical Notes for Debugging

**Gemini Live (WebSocket audio):**
- Protocol: PCM audio at 24kHz, 16-bit, mono
- Push-to-talk: client sends `start_audio` / stop sends remaining PCM + `end_of_turn`
- Pre-warming: WebSocket connects on page load, before first PTT press (reduces TTFB)
- Barge-in: pressing PTT while Aura is speaking cancels audio and sends new utterance

**Room JWT Security:**
- Room `room_id` is NEVER taken from URL params or LLM arguments inside tool calls
- It's extracted exclusively from a signed JWT: `verify_room_token(token)` in `guest_ws.py`
- Every tool call that writes to Firestore uses the JWT-verified room_id

**Agent Isolation:**
- Three completely separate AI agents: GUEST_AGENT, ADMIN_AGENT, KITCHEN_AGENT
- Zero tool overlap — each agent has its own tools array and system prompt
- Defined in `backend/agents/` — a new agent should extend AgentDefinition

**Services → Guest AI flow:**
- Admin configures services in Settings page → saved to `hotels/{id}` Firestore document
- Backend `load_hotel_config()` reads from Firestore on each new WebSocket session
- `_build_services_info()` converts structured data → readable text
- Injected into Gemini system prompt under "HOTEL SERVICES & FACILITIES"
- Guest asks "WiFi password?" → Aura reads from system prompt context, no tool call needed

**POS Adapter Pattern:**
- `get_pos_adapter(provider)` returns the right adapter
- All adapters implement `place_order(items)` → returns `{success, order_id, ...}`
- Mock adapter always succeeds and logs payloads to console for demo inspection

---

## Post-Hackathon / Production Checklist

- [ ] Replace Firebase demo project with production project
- [ ] Set up Firebase App Check for Guest PWA (prevent token abuse)
- [ ] Enable Firebase Auth email verification for staff accounts
- [ ] Set up Firestore backups (daily export to GCS)
- [ ] Add Cloud Run min-instances=1 to prevent cold starts
- [ ] Configure custom domain for all 4 hosting targets
- [ ] Connect real POS (Petpooja/Square) credentials in Admin Settings
- [ ] Set up FCM for Staff App push notifications
- [ ] Enable Cloud Run VPC connector for private Firestore access
- [ ] Review and tighten Firestore rules (remove `allow read: if true` from production)

---

*AURA v1.0 · Built for Google Gemini Hackathon · Team AURA · Narayan Ajanikar*
