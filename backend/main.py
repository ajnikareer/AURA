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

from routers import guest_ws, admin_chat, orders, tickets, hotels

app = FastAPI(title='AURA Backend', version='0.1.0')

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

@app.get('/api/health')
async def health():
    return {'status': 'ok', 'service': 'AURA Backend'}
