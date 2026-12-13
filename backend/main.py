"""
AURA Backend — FastAPI
─────────────────────
Routes:
  WS  /ws/guest          — Gemini 2.5 Flash Live proxy (guest AI)
  POST /api/admin/chat   — Gemini 2.5 Flash text (AURA Command)
  GET  /api/hotel/{id}   — Hotel config
  POST /api/orders       — Place room order
  GET  /api/orders/{id}  — Order status
  GET  /api/tickets      — Active tickets
  POST /api/tickets      — Create ticket
  PUT  /api/tickets/{id} — Update ticket
  GET  /api/health       — Health check
"""

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

# Firebase Admin init
import firebase_admin
from firebase_admin import credentials, firestore as fs_admin

if not firebase_admin._apps:
    cred = credentials.ApplicationDefault()   # uses GOOGLE_APPLICATION_CREDENTIALS
    firebase_admin.initialize_app(cred, {'projectId': os.getenv('GOOGLE_CLOUD_PROJECT')})

db = fs_admin.client()

from routers import guest_ws, admin_chat, orders, tickets, hotels, auth, kds, kds_voice, admin_voice, staff, onboarding, qloo
from routers.kds import ws_router as kds_ws_router
import mcp_server

app = FastAPI(title='AURA Backend', version='0.2.0')

app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],    # restrict in production
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)

# ── Routers ───────────────────────────────────────────
app.include_router(guest_ws.router)
app.include_router(admin_chat.router, prefix='/api/admin')
app.include_router(orders.router,     prefix='/api')
app.include_router(tickets.router,    prefix='/api')
app.include_router(hotels.router,     prefix='/api')
app.include_router(auth.router,       prefix='/api')    # POST /api/auth/room-token
app.include_router(kds.router,        prefix='/api')    # POST /api/kds/...
app.include_router(kds_ws_router)                       # WS  /ws/kds (no prefix)
app.include_router(kds_voice.router)                    # WS  /ws/kds-voice (Kitchen Gemini Live)
app.include_router(mcp_server.router)                   # MCP /mcp & /mcp/tools


@app.on_event("startup")
async def preload_cache():
    """Pre-warm hotel config, menu, and staff cache on container startup."""
    try:
        await guest_ws.warm_hotel_cache("demo-hotel")
    except Exception as e:
        print(f"[AURA Startup Cache] {e}")
app.include_router(admin_voice.router)                  # WS  /ws/admin-voice (Admin Gemini Live)
app.include_router(staff.router,      prefix='/api/admin')  # POST /api/admin/staff
app.include_router(onboarding.router, prefix='/api/admin')  # POST /api/admin/import-parse|commit
app.include_router(qloo.router)                               # GET  /api/guest/qloo-curate

@app.get('/api/health')
async def health():
    return {'status': 'ok', 'service': 'AURA Backend'}
