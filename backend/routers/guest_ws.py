"""
/ws/guest — Gemini 2.5 Flash Live WebSocket proxy

Flow:
  Client (PWA) ──audio──► FastAPI ──audio──► Gemini Live API
  Client (PWA) ◄─audio──  FastAPI ◄─audio──  Gemini Live API

Also handles:
  - Loading hotel system prompt from Firestore
  - Injecting dynamic content signals (menu cards, spa slots, etc.)
  - Sending AI greeting on connect
"""

import os, json, asyncio, base64, uuid, time
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, HTTPException
from pydantic import BaseModel
from typing import Optional, Any
from google import genai
from google.genai import types
from firebase_admin import firestore

# Room JWT verification — room_id ALWAYS extracted from verified JWT, never from URL param
from routers.auth import verify_room_token, _log_security_event

# POS adapter — translates canonical orders to POS schema at network boundary
from pos import get_pos_adapter, _to_petpooja, _to_square

# Agent definition — single source of truth for Guest AI persona, tools, prompt
from agents.guest import GUEST_AGENT

router = APIRouter()
db     = firestore.client()

live_client = genai.Client(
    api_key=os.getenv('GOOGLE_API_KEY'),
    http_options={'api_version': 'v1beta'},
)

alpha_client = genai.Client(
    api_key=os.getenv('GOOGLE_API_KEY'),
    http_options={'api_version': 'v1alpha'},
)


def _resolve_room_identity(hotel_id: str, room: Optional[str], token: Optional[str]) -> tuple[str, str, str]:
    """Resolve (hotel_id, room_id, auth_mode) with strict JWT verification."""
    if token:
        try:
            claims = verify_room_token(token)
            return claims["hotel_id"], claims["room_id"], "jwt"
        except Exception as e:
            _log_security_event(hotel_id, "INVALID_ROOM_TOKEN", {
                "token_prefix": (token or "")[:20],
                "error": str(e),
            })
            raise ValueError("Invalid room token. Please scan QR code again.")
    if os.getenv("REQUIRE_ROOM_TOKEN", "").lower() == "true":
        raise PermissionError("Room token required.")
    return hotel_id, (room or "101"), "demo"


class LiveTokenRequest(BaseModel):
    hotel_id:   str = "demo-hotel"
    room:       Optional[str] = None
    token:      Optional[str] = None
    session_id: Optional[str] = None
    guest_name: Optional[str] = None


class GuestToolRequest(BaseModel):
    hotel_id:       str = "demo-hotel"
    room:           Optional[str] = None
    token:          Optional[str] = None
    session_id:     Optional[str] = None
    guest_name:     Optional[str] = None
    function_calls: list[dict[str, Any]] = []


@router.post("/api/guest/live-token")
async def create_guest_live_token(body: LiveTokenRequest):
    """Mint a 1-hop Gemini Live Ephemeral Token locked to the verified room's prompt & tools."""
    try:
        hotel_id, room_id, auth_mode = _resolve_room_identity(body.hotel_id, body.room, body.token)
    except ValueError as e:
        raise HTTPException(401, str(e))
    except PermissionError as e:
        raise HTTPException(403, str(e))

    config = await load_hotel_config(hotel_id)
    system_prompt = build_system_prompt(config, room_id, guest_name=body.guest_name, hotel_id=hotel_id)
    live_config = GUEST_AGENT.gemini_live_config(system_prompt)
    model_path = f"models/{GUEST_AGENT.model}"

    now = datetime.now(timezone.utc)
    try:
        auth_token = await alpha_client.aio.auth_tokens.create(
            config=types.CreateAuthTokenConfig(
                uses=1,
                expire_time=now + timedelta(minutes=30),
                new_session_expire_time=now + timedelta(minutes=2),
                live_connect_constraints=types.LiveConnectConstraints(
                    model=model_path,
                    config=types.LiveConnectConfig(**live_config),
                ),
            )
        )
    except Exception as e:
        # Fallback to 2.5 native audio if gemini-4-live is not enabled on this key
        if GUEST_AGENT.model != "gemini-2.5-flash-native-audio-preview-12-2025":
            print(f"[AURA] {model_path} ephemeral token failed ({e}); falling back to 2.5 native audio")
            model_path = "models/gemini-2.5-flash-native-audio-preview-12-2025"
            live_config["thinking_config"] = {"thinking_budget": 0}
            auth_token = await alpha_client.aio.auth_tokens.create(
                config=types.CreateAuthTokenConfig(
                    uses=1,
                    expire_time=now + timedelta(minutes=30),
                    new_session_expire_time=now + timedelta(minutes=2),
                    live_connect_constraints=types.LiveConnectConstraints(
                        model=model_path,
                        config=types.LiveConnectConfig(**live_config),
                    ),
                )
            )
        else:
            raise
    tok = auth_token.name
    return {
        "ephemeral_token": tok,
        "ws_url": f"wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token={tok}",
        "model": model_path,
        "hotel_id": hotel_id,
        "room_id": room_id,
        "auth_mode": auth_mode,
    }


# All tools run synchronously (~300ms) so Gemini Live always speaks a grounded confirmation after toolResponse.
NON_BLOCKING_ACTION_TOOLS = set()


@router.post("/api/guest/tool")
async def execute_guest_tool_rest(body: GuestToolRequest):
    """Execute Gemini Live tool calls securely on the backend with verified Room JWT."""
    try:
        hotel_id, room_id, _ = _resolve_room_identity(body.hotel_id, body.room, body.token)
    except ValueError as e:
        raise HTTPException(401, str(e))
    except PermissionError as e:
        raise HTTPException(403, str(e))

    session_state = {
        "session_id": body.session_id,
        "guest_name": body.guest_name,
    }
    responses = []
    dynamic_contents = []
    for fc in body.function_calls:
        name = fc.get("name", "")
        args = dict(fc.get("args") or {})
        args.pop("room_id", None)
        args.pop("room", None)
        result = await execute_tool(name, args, hotel_id, room_id, session_state=session_state)
        widget = result.pop("_widget", None)
        if widget:
            dynamic_contents.append(widget)

        resp_obj = {"id": fc.get("id"), "name": name, "response": result}
        if name in NON_BLOCKING_ACTION_TOOLS:
            resp_obj["scheduling"] = "WHEN_IDLE" if result.get("dnd_active") else "SILENT"
        responses.append(resp_obj)

        if name == "remember_guest_name" and result.get("success") and result.get("name"):
            dynamic_contents.append({"type": "guest_name_captured", "name": result["name"]})

    return {
        "function_responses": responses,
        "dynamic_contents": dynamic_contents,
    }


def _ts_to_obj(val):
    if hasattr(val, "timestamp"):
        return {"seconds": int(val.timestamp())}
    return None


@router.get("/api/guest/requests")
async def get_guest_requests(
    hotel_id: str = "demo-hotel",
    room: Optional[str] = None,
    token: Optional[str] = None,
    session_id: Optional[str] = None,
):
    """Fetch live orders and tickets for the guest's verified Room JWT session."""
    try:
        hotel_id, room_id, _ = _resolve_room_identity(hotel_id, room, token)
    except ValueError as e:
        raise HTTPException(401, str(e))
    except PermissionError as e:
        raise HTTPException(403, str(e))

    orders, tickets = [], []
    if session_id:
        o_docs = db.collection("hotels").document(hotel_id).collection("orders").where("session_id", "==", session_id).stream()
        t_docs = db.collection("hotels").document(hotel_id).collection("tickets").where("session_id", "==", session_id).stream()
    else:
        o_docs = db.collection("hotels").document(hotel_id).collection("orders").where("room_number", "==", str(room_id)).stream()
        t_docs = db.collection("hotels").document(hotel_id).collection("tickets").where("room_number", "==", str(room_id)).stream()

    for d in o_docs:
        data = d.to_dict() or {}
        orders.append({
            "id": d.id,
            "items": data.get("items", []),
            "status": data.get("status", "received"),
            "total": data.get("total", 0),
            "eta_minutes": data.get("eta_minutes", 25),
            "created_at": _ts_to_obj(data.get("created_at")),
        })
    for d in t_docs:
        data = d.to_dict() or {}
        tickets.append({
            "id": d.id,
            "type": data.get("type"),
            "issue_type": data.get("issue_type") or data.get("type"),
            "description": data.get("description", ""),
            "status": data.get("status", "open"),
            "created_at": _ts_to_obj(data.get("created_at")),
        })

    orders.sort(key=lambda x: (x["created_at"] or {}).get("seconds", 0), reverse=True)
    tickets.sort(key=lambda x: (x["created_at"] or {}).get("seconds", 0), reverse=True)
    return {"orders": orders, "tickets": tickets}


class SessionSummaryRequest(BaseModel):
    hotel_id:   str = "demo-hotel"
    room_id:    str = "101"
    session_id: Optional[str] = None


@router.post("/api/guest/session-summary")
async def generate_session_summary(req: SessionSummaryRequest):
    """
    Generate AI sentiment + summary for a completed guest session.
    Called after session ends (or on-demand from Admin).
    Persists result to Firestore sessions subcollection.
    """
    import re as _re
    hotel_id   = req.hotel_id
    room_id    = req.room_id
    session_id = req.session_id

    # Use the already-imported google-genai SDK (new unified SDK)
    ss_client = genai.Client(api_key=os.environ.get("GOOGLE_API_KEY", ""))

    # Fetch session's orders and tickets for context
    orders_ref  = db.collection('hotels').document(hotel_id).collection('orders')
    tickets_ref = db.collection('hotels').document(hotel_id).collection('tickets')

    if session_id:
        orders  = [d.to_dict() for d in orders_ref.where('session_id', '==', session_id).stream()]
        tickets = [d.to_dict() for d in tickets_ref.where('session_id', '==', session_id).stream()]
    else:
        orders  = [d.to_dict() for d in orders_ref.where('room_id', '==', str(room_id)).limit(10).stream()]
        tickets = [d.to_dict() for d in tickets_ref.where('room_id', '==', str(room_id)).limit(10).stream()]

    guest_name = 'Guest'
    if orders:
        guest_name = orders[0].get('guest_name') or guest_name
    elif tickets:
        guest_name = tickets[0].get('guest_name') or guest_name

    context_lines = []
    for o in orders[:5]:
        items_str = ', '.join(f"{i.get('name', '?')} x{i.get('quantity',1)}" for i in o.get('items', []))
        context_lines.append(f"- Food order: {items_str} (status: {o.get('status', '?')})")
    for t in tickets[:5]:
        context_lines.append(f"- Request: {t.get('issue_type', t.get('type', '?'))} — {t.get('description', '')[:60]} (status: {t.get('status', '?')})")

    if not context_lines:
        context_lines = ['- No interactions recorded this session.']

    prompt = (
        "You are the AURA hotel AI. Analyse this hotel guest session and return ONLY valid JSON (no markdown).\n\n"
        f"Guest: {guest_name}, Room {room_id}\n"
        "Session interactions:\n"
        + "\n".join(context_lines) +
        '\n\nReturn exactly this JSON structure:\n'
        '{"sentiment": "Positive" or "Neutral" or "Frustrated", '
        '"summary": "One sentence summary of what the guest needed", '
        '"unresolved_issues": ["list of any unresolved requests, or empty array"]}'
    )

    try:
        resp = ss_client.models.generate_content(
            model='gemini-3.5-flash-lite',
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.1, max_output_tokens=256),
        )
        raw = resp.text.strip()
        raw = _re.sub(r'^```(?:json)?\s*', '', raw)
        raw = _re.sub(r'\s*```$', '', raw)
        result = json.loads(raw)
    except Exception:
        result = {'sentiment': 'Neutral', 'summary': f'Session with {guest_name}', 'unresolved_issues': []}

    # Persist to Firestore
    if session_id:
        sess_ref = (db.collection('hotels').document(hotel_id)
                      .collection('rooms').document(str(room_id))
                      .collection('sessions').document(session_id))
        sess_ref.set({
            'sentiment':         result.get('sentiment'),
            'summary':           result.get('summary'),
            'unresolved_issues': result.get('unresolved_issues', []),
        }, merge=True)

    return {'success': True, 'room_id': str(room_id), 'session_id': session_id, **result}


CACHE_TTL_SECONDS = 300  # 5-minute TTL for hotel config, menu, and staff

_config_cache: dict[str, tuple[float, dict]] = {}
_menu_cache:   dict[str, tuple[float, list]] = {}


async def warm_hotel_cache(hotel_id: str = 'demo-hotel'):
    """Preload hotel config, menu, and staff into 300s memory cache at startup."""
    await load_hotel_config(hotel_id)
    load_hotel_menu_cached(hotel_id)
    _load_staff_cached(hotel_id)


async def load_hotel_config(hotel_id: str) -> dict:
    """Load hotel config from Firestore with 300s in-memory cache."""
    now_ts = time.time()
    cached = _config_cache.get(hotel_id)
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]
    try:
        doc = db.collection('hotels').document(hotel_id).get()
        if doc.exists:
            data = doc.to_dict()
            _config_cache[hotel_id] = (now_ts, data)
            return data
    except Exception as e:
        print(f'[AURA] Firestore load failed: {e}')
    return {
        'hotel_name':   'The Grand Hotel',
        'avatar_name':  'Mira',
        'brand_color':  '#1EC8B0',
        'amenities':    {'pool': 'Open 6am–10pm', 'gym': 'Open 24hrs', 'restaurant': 'Open 7am–11pm'},
        'menu_summary': 'Indian, continental, and local cuisine available.',
    }


def load_hotel_menu_cached(hotel_id: str) -> list[dict]:
    """Load hotel menu items from Firestore with 300s in-memory cache."""
    now_ts = time.time()
    cached = _menu_cache.get(hotel_id)
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]
    try:
        docs = db.collection('hotels').document(hotel_id).collection('menu').stream()
        items = [{'id': d.id, **d.to_dict()} for d in docs]
        _menu_cache[hotel_id] = (now_ts, items)
        return items
    except Exception as e:
        print(f'[AURA] Menu cache load failed: {e}')
        return []


def _format_menu_for_prompt(items: list[dict]) -> str:
    if not items:
        return 'Indian, continental, and local cuisine available.'
    lines = []
    for it in items:
        avail = 'available' if it.get('available', True) else 'unavailable'
        diet = f" ({', '.join(it['dietary'])})" if it.get('dietary') else ''
        lines.append(f"{it.get('name', 'Item')} ₹{it.get('price', 0)}{diet} [{avail}]")
    return '; '.join(lines)


def _build_services_info(config: dict) -> str:
    """Convert hotel services config → readable text for Gemini system prompt."""
    lines = []

    # New structured services format (from Settings.jsx services section)
    services = config.get('services', {})
    for svc_id, svc_data in services.items():
        if not isinstance(svc_data, dict) or not svc_data.get('enabled'):
            continue
        # Build a readable line for each service
        label_map = {
            'wifi': 'WiFi',
            'pool': 'Swimming Pool',
            'gym': 'Fitness Center',
            'restaurant': 'Restaurant',
            'spa': 'Spa & Wellness',
            'checkout': 'Check-out Policy',
            'parking': 'Parking',
            'room_service': 'Room Service',
            'bar': 'Bar/Lounge',
            'business_center': 'Business Center',
        }
        label = label_map.get(svc_id, svc_id.replace('_', ' ').title())
        parts = []
        for k, v in svc_data.items():
            if k == 'enabled' or not v:
                continue
            if isinstance(v, bool):
                parts.append(f"{k.replace('_',' ')}: {'Yes' if v else 'No'}")
            else:
                parts.append(f"{k.replace('_',' ')}: {v}")
        if parts:
            lines.append(f"• {label}: {' | '.join(parts)}")

    # Custom services
    custom_services = config.get('custom_services', [])
    for svc in custom_services:
        if svc.get('name') and svc.get('description'):
            lines.append(f"• {svc['name']}: {svc['description']}")

    # Legacy amenities format (backward compatibility)
    if not lines:
        amenities = config.get('amenities', {})
        for k, v in amenities.items():
            if v:
                lines.append(f"• {k.replace('_',' ').title()}: {v}")

    if not lines:
        return "Contact the front desk for information about hotel facilities."

    return '\n'.join(lines)


def build_system_prompt(config: dict, room_id: str, guest_name: str = None, hotel_id: str = 'demo-hotel') -> str:
    """Build guest system prompt using GUEST_AGENT template."""
    avatar_name = config.get('avatar_name', GUEST_AGENT.persona_name)
    hotel_name  = config.get('hotel_name', 'The Grand Hotel')

    # Guard: never mistake AI's own name for the guest's name
    if guest_name and guest_name.strip().lower() in (avatar_name.strip().lower(), 'mira', 'aura'):
        guest_name = None

    if guest_name:
        guest_ref = f"The guest's name is {guest_name}. Address them by name."
        greeting_instruction = (
            f'Greet the guest by name: "Namaste {guest_name}! Welcome to {hotel_name}. '
            f"I'm {avatar_name}, your personal concierge. How may I make your stay special today?\""
        )
    else:
        guest_ref = "You don't know the guest's name yet — ask for it in your opening greeting."
        greeting_instruction = (
            f'Start with: "Namaste, welcome to {hotel_name}! I\'m {avatar_name}, your personal AI concierge. '
            f"May I know your name and which language you'd prefer — English, Hindi, or another language?\" — then wait for their response. "
            f"Once they tell you their name (and optionally language preference), call remember_guest_name first, "
            f"then after the tool result reply ONCE in their chosen language (e.g., if Hindi/Hinglish: \"Aap se milkar bahut khushi hui, [name]! Batayiye, aaj main aapki kya madad kar sakti hoon?\" or if English: \"Lovely to meet you, [name]! How may I make your stay special today?\"), "
            f"and stay locked in that chosen language for the rest of the conversation. Never repeat a response twice."
        )

    menu_items   = load_hotel_menu_cached(hotel_id)
    menu_summary = _format_menu_for_prompt(menu_items) if menu_items else config.get('menu_summary', 'Indian, continental and local cuisine available.')

    return GUEST_AGENT.build_system_prompt(
        avatar_name          = avatar_name,
        hotel_name           = hotel_name,
        room_id              = room_id,
        services_info        = _build_services_info(config),
        menu_summary         = menu_summary,
        guest_ref            = guest_ref,
        greeting_instruction = greeting_instruction,
    )


@router.websocket('/ws/guest')
async def guest_websocket(
    ws: WebSocket,
    hotel_id: str = Query(default='demo'),
    room: Optional[str] = Query(default=None),          # DEPRECATED — ignored; kept for backward compat
    token: Optional[str] = Query(default=None),         # Signed Room JWT (required in production)
    session_id: Optional[str] = Query(default=None),    # Per-stay session identifier from PWA
    guest_name: Optional[str] = Query(default=None),    # Guest name for personalized greeting
):
    await ws.accept()

    # ── Room identity — ALWAYS from verified JWT ──────────────────────────
    auth_mode = "demo"
    if token:
        try:
            claims    = verify_room_token(token)
            hotel_id  = claims["hotel_id"]
            room_id   = claims["room_id"]
            auth_mode = "jwt"
        except Exception as e:
            # Prompt injection / forged token attempt → log and reject
            _log_security_event(hotel_id, "INVALID_ROOM_TOKEN", {
                "token_prefix": (token or "")[:20],
                "error": str(e),
            })
            await ws.send_json({"type": "error", "message": "Invalid room token. Please scan QR code again."})
            await ws.close(code=4001)
            return
    else:
        # Demo / local dev fallback — accept ?room= param
        # In production, enforce token-only by setting REQUIRE_ROOM_TOKEN=true
        if os.getenv("REQUIRE_ROOM_TOKEN", "").lower() == "true":
            await ws.send_json({"type": "error", "message": "Room token required."})
            await ws.close(code=4001)
            return
        room_id = room or "101"

    config = await load_hotel_config(hotel_id)
    system_prompt = build_system_prompt(config, room_id, guest_name=guest_name, hotel_id=hotel_id)

    # ── Per-session turn tracking ─────────────────────────────────────────────
    # turn_epoch prevents stale tool calls from interrupted turns.
    # When guest barges in, epoch increments. Any tool call bound to old epoch is dropped.
    session_state = {
        "turn_epoch":      0,       # incremented on every new guest utterance start
        "active_turn_id":  None,    # UUID per turn
        "t1_last_pcm_in":  None,    # timestamp: last PCM frame received from guest
        "t0_ptt_release":  None,    # timestamp sent by client on PTT release
        "first_audio_sent": False,  # have we sent t2 for this turn yet?
        "session_id":      session_id,   # per-stay session from PWA query param
        "guest_name":      guest_name,   # guest name for personalisation
    }

    gemini_task = None
    try:
        # Connect to Gemini Live — using GUEST_AGENT definition
        live_config = GUEST_AGENT.gemini_live_config(system_prompt)

        async with live_client.aio.live.connect(model=GUEST_AGENT.model, config=live_config) as gemini_session:

            await ws.send_json({
                "type":      "session_ready",
                "hotel_id":  hotel_id,
                "room_id":   room_id,
                "auth_mode": auth_mode,
            })

            # Send initial greeting trigger
            await gemini_session.send(input='[SESSION_START]', end_of_turn=True)

            async def receive_from_gemini():
                """Forward Gemini responses, native barge-ins, and native transcriptions across all turns."""
                try:
                    while True:
                        async for response in gemini_session.receive():
                            sc = getattr(response, 'server_content', None)

                            if sc:
                                # ── Native Gemini Live barge-in detection ─────────────
                                if getattr(sc, 'interrupted', False):
                                    session_state["turn_epoch"]      += 1
                                    session_state["active_turn_id"]   = str(uuid.uuid4())[:8]
                                    session_state["first_audio_sent"] = False
                                    await ws.send_json({
                                        "type":    "interrupted",
                                        "epoch":   session_state["turn_epoch"],
                                        "turn_id": session_state["active_turn_id"],
                                    })

                                # ── Native input audio transcription (guest voice) ────
                                in_tx = getattr(sc, 'input_transcription', None)
                                if in_tx and getattr(in_tx, 'text', None):
                                    await ws.send_json({
                                        'type':    'transcript',
                                        'role':    'user',
                                        'text':    in_tx.text,
                                        'partial': True,
                                    })

                                # ── Native output audio transcription (Mira voice) ────
                                out_tx = getattr(sc, 'output_transcription', None)
                                if out_tx and getattr(out_tx, 'text', None):
                                    await ws.send_json({
                                        'type':    'transcript',
                                        'role':    'assistant',
                                        'text':    out_tx.text,
                                        'partial': True,
                                    })
                                    content_signal = extract_content_signal(out_tx.text)
                                    if content_signal:
                                        await ws.send_json({'type': 'dynamic_content', 'content': content_signal})

                                if getattr(sc, 'model_turn', None) and getattr(sc.model_turn, 'parts', None):
                                    for part in sc.model_turn.parts:
                                        if hasattr(part, 'inline_data') and part.inline_data:
                                            if not session_state["active_turn_id"]:
                                                session_state["active_turn_id"] = str(uuid.uuid4())[:8]

                                            # ── t2: first audio byte back from Gemini ──
                                            t2 = time.perf_counter() * 1000   # ms
                                            audio_b64 = base64.b64encode(part.inline_data.data).decode()

                                            # Include latency metadata on the FIRST chunk of each turn
                                            extra = {}
                                            if not session_state["first_audio_sent"] and session_state["t1_last_pcm_in"]:
                                                model_ms = round(t2 - session_state["t1_last_pcm_in"])
                                                extra = {
                                                    "turn_id":                session_state["active_turn_id"],
                                                    "t2_gemini_first_out_ms": round(t2),
                                                    "model_latency_ms":       model_ms,
                                                }
                                                session_state["first_audio_sent"] = True

                                            await ws.send_json({'type': 'audio_chunk', 'audio_b64': audio_b64, **extra})

                                        if hasattr(part, 'text') and part.text and not getattr(part, 'thought', False):
                                            await ws.send_json({'type': 'transcript', 'role': 'assistant', 'text': part.text})
                                            content_signal = extract_content_signal(part.text)
                                            if content_signal:
                                                await ws.send_json({'type': 'dynamic_content', 'content': content_signal})

                            if response.tool_call:
                                # Bind tool call to current epoch — drop if guest has already interrupted
                                bound_epoch = session_state["turn_epoch"]
                                fn_responses, widget_events = await handle_tool_call(
                                    response.tool_call, hotel_id, room_id,
                                    turn_epoch=bound_epoch, session_state=session_state
                                )
                                await gemini_session.send_tool_response(function_responses=fn_responses)
                                # Emit inline chat widgets to PWA
                                for widget in widget_events:
                                    await ws.send_json({'type': 'dynamic_content', 'content': widget})
                                # Notify PWA if guest name was just captured
                                if any(
                                    getattr(fc, 'name', None) == 'remember_guest_name'
                                    for fc in (response.tool_call.function_calls or [])
                                ):
                                    captured_name = session_state.get('guest_name')
                                    if captured_name:
                                        await ws.send_json({
                                            'type': 'dynamic_content',
                                            'content': {'type': 'guest_name_captured', 'name': captured_name}
                                        })

                            if sc and getattr(sc, 'turn_complete', False):
                                await ws.send_json({'type': 'audio_done', 'turn_id': session_state["active_turn_id"]})
                                session_state["first_audio_sent"] = False
                                session_state["active_turn_id"]   = str(uuid.uuid4())[:8]
                except asyncio.CancelledError:
                    pass
                except Exception as rx_err:
                    print(f'[AURA Gemini RX Error] {rx_err}', flush=True)
                    try:
                        await ws.send_json({'type': 'error', 'message': f'Gemini RX: {rx_err}'})
                    except Exception:
                        pass

            # Start receiving from Gemini in background
            gemini_task = asyncio.create_task(receive_from_gemini())

            # Main loop: receive from client
            while True:
                data = json.loads(await ws.receive_text())

                # Security: block room_id override attempts
                if "room_id" in data and data.get("room_id") != room_id:
                    _log_security_event(hotel_id, "PROMPT_INJECTION_ATTEMPT", {
                        "claimed_room": data.get("room_id"),
                        "actual_room":  room_id,
                        "msg_type":     data.get("type"),
                    })
                    continue   # silently discard

                msg_type = data.get('type')

                if msg_type == 'audio_chunk':
                    # ── t1: PCM arriving at gateway ──
                    session_state["t1_last_pcm_in"] = time.perf_counter() * 1000
                    audio_data = base64.b64decode(data['audio_b64'])
                    await gemini_session.send_realtime_input(
                        audio=types.Blob(data=audio_data, mime_type='audio/pcm;rate=16000')
                    )

                elif msg_type == 'start_listening':
                    # New turn begins — increment epoch so any in-flight tools from previous turn are invalidated
                    session_state["turn_epoch"]       += 1
                    session_state["active_turn_id"]    = str(uuid.uuid4())[:8]
                    session_state["first_audio_sent"]  = False
                    session_state["t1_last_pcm_in"]    = None
                    # Notify client of turn start + epoch
                    await ws.send_json({
                        "type":      "turn_start",
                        "turn_id":   session_state["active_turn_id"],
                        "epoch":     session_state["turn_epoch"],
                    })

                elif msg_type == 'speech_end':
                    # Continuous duplex mode: client VAD noted end of guest speech for t0 latency tracking
                    session_state["t0_ptt_release"]   = data.get("t0_ms")
                    session_state["first_audio_sent"] = False
                    if not session_state["active_turn_id"]:
                        session_state["active_turn_id"] = str(uuid.uuid4())[:8]

                elif msg_type == 'stop_listening':
                    # Explicit mic mute / PTT release — record t0 and flush audio stream
                    session_state["t0_ptt_release"] = data.get("t0_ms")
                    await gemini_session.send_realtime_input(audio_stream_end=True)
                    await ws.send_json({
                        "type":    "turn_processing",
                        "turn_id": session_state["active_turn_id"],
                    })

                elif msg_type == 'barge_in':
                    # Guest interrupted mid-response — increment epoch, stop current playback
                    session_state["turn_epoch"]       += 1
                    session_state["first_audio_sent"]  = False
                    await ws.send_json({
                        "type":    "barge_in_ack",
                        "epoch":   session_state["turn_epoch"],
                    })

                elif msg_type == 'text_message':
                    session_state["turn_epoch"]      += 1
                    session_state["active_turn_id"]   = str(uuid.uuid4())[:8]
                    session_state["first_audio_sent"] = False
                    text = data.get('text', '')
                    await ws.send_json({'type': 'transcript', 'role': 'user', 'text': text})
                    await gemini_session.send(input=text, end_of_turn=True)

                elif msg_type == 'session_config':
                    pass   # already loaded at connect

                elif msg_type == 'latency_ack':
                    # Client reporting t3 (first audio byte played) — log full TTFB
                    t3  = data.get("t3_ms")
                    t0  = session_state.get("t0_ptt_release")
                    tid = data.get("turn_id")
                    if t3 and t0:
                        ttfb = round(t3 - t0)
                        print(f'[AURA Latency] turn={tid} TTFB={ttfb}ms '
                              f't0(PTT)={round(t0)}ms t3(audio)={round(t3)}ms')
                        # Store in Firestore for telemetry dashboard
                        try:
                            db.collection("hotels").document(hotel_id) \
                              .collection("latency_log").add({
                                "turn_id": tid,
                                "ttfb_ms": ttfb,
                                "room_id": room_id,
                                "ts":      firestore.SERVER_TIMESTAMP,
                            })
                        except Exception:
                            pass

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f'[AURA WS] Error: {e}')
        try:
            await ws.send_json({'type': 'error', 'message': str(e)})
        except:
            pass
    finally:
        if gemini_task:
            gemini_task.cancel()


async def handle_tool_call(tool_call, hotel_id: str, room_id: str,
                           turn_epoch: int = 0, session_state: dict = None) -> tuple:
    """
    Execute tool calls from Gemini.
    Returns (fn_responses, widget_events) where widget_events is a list of
    dynamic_content dicts to send to the PWA as inline chat widgets.
    """
    results       = []
    widget_events = []

    for fc in tool_call.function_calls:
        name = fc.name
        args = dict(fc.args or {})
        # SECURITY: strip any room_id/room the LLM tries to inject
        args.pop("room_id", None)
        args.pop("room",    None)

        # Stale-call guard: if epoch has advanced since this tool was queued, drop it
        current_epoch = (session_state or {}).get("turn_epoch", 0)
        is_stale = current_epoch > turn_epoch

        # State-changing tools (POS, tickets) are dropped if stale
        DESTRUCTIVE_TOOLS = {"place_order", "book_spa", "raise_housekeeping_ticket", "request_checkout"}
        if is_stale and name in DESTRUCTIVE_TOOLS:
            print(f"[AURA] Dropping stale tool call '{name}' (epoch {turn_epoch} < current {current_epoch})")
            results.append(types.FunctionResponse(
                id=fc.id,
                name=name,
                response={
                    "dropped": True,
                    "reason": "Guest interrupted — this tool call was superseded",
                },
            ))
            continue

        result = await execute_tool(name, args, hotel_id, room_id, session_state=session_state)

        # Extract widget payload before sending result to Gemini
        widget = result.pop('_widget', None)
        if widget:
            widget_events.append(widget)

        fr_kwargs = {"id": fc.id, "name": name, "response": result}
        if name in NON_BLOCKING_ACTION_TOOLS:
            fr_kwargs["scheduling"] = "WHEN_IDLE" if result.get("dnd_active") else "SILENT"
        results.append(types.FunctionResponse(**fr_kwargs))

    return results, widget_events


_staff_cache: dict[str, tuple[float, list]] = {}


def _load_staff_cached(hotel_id: str) -> list:
    now_ts = time.time()
    cached = _staff_cache.get(hotel_id)
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]
    docs = list(db.collection('hotels').document(hotel_id).collection('staff').stream())
    candidates = [(d.id, d.to_dict() or {}) for d in docs]
    _staff_cache[hotel_id] = (now_ts, candidates)
    return candidates


def _auto_assign_staff(hotel_id: str, department: str) -> tuple[Optional[str], Optional[str]]:
    """
    AI task orchestration: pick an available on-shift staff member in the matching
    department, mark them 'busy' asynchronously, and return (staff_name, staff_id).
    Uses a 300s in-memory staff cache to keep voice tool latency fast.
    """
    try:
        candidates = _load_staff_cached(hotel_id)

        if not candidates:
            return None, None

        dept_l = (department or '').lower()
        def _pick(pool):
            for sid, sdata in pool:
                if (sdata.get('status') or 'available') != 'busy':
                    return sid, sdata
            return pool[0] if pool else (None, None)

        on_shift_dept = [(sid, s) for sid, s in candidates if (s.get('on_shift') or s.get('shift_active')) and (s.get('department') or '').lower() == dept_l]
        on_shift_any  = [(sid, s) for sid, s in candidates if (s.get('on_shift') or s.get('shift_active'))]
        dept_any      = [(sid, s) for sid, s in candidates if (s.get('department') or '').lower() == dept_l]

        sid, sdata = _pick(on_shift_dept)
        if not sid:
            sid, sdata = _pick(dept_any)
        if not sid:
            sid, sdata = _pick(on_shift_any)
        if not sid:
            sid, sdata = _pick(candidates)
        if not sid:
            return None, None

        sdata['status'] = 'busy'
        try:
            loop = asyncio.get_running_loop()
            loop.run_in_executor(
                None,
                lambda: db.collection('hotels').document(hotel_id).collection('staff').document(sid).set({'status': 'busy'}, merge=True)
            )
        except RuntimeError:
            db.collection('hotels').document(hotel_id).collection('staff').document(sid).set({'status': 'busy'}, merge=True)
        return sdata.get('name') or sdata.get('email') or sid, sid
    except Exception as e:
        print(f'[AURA Staff Assign] {e}')
        return None, None


async def execute_tool(name: str, args: dict, hotel_id: str, room_id: str, session_state: dict = None) -> dict:
    """Execute a single tool and return result."""
    try:
        if name == 'get_menu':
            # Read from 60s in-memory menu cache
            all_items = load_hotel_menu_cached(hotel_id)
            cat = (args.get('category') or '').strip().lower()
            if cat and cat != 'all':
                items = [i for i in all_items if (i.get('category') or '').lower() == cat]
            else:
                items = list(all_items)
            return {
                'items': items, 'currency': 'INR',
                '_widget': {'type': 'menu', 'items': items[:8], 'currency': 'INR'},
            }

        elif name == 'place_order':
            order_id  = f"ORD-{uuid.uuid4().hex[:8].upper()}"
            order_ref = db.collection('hotels').document(hotel_id).collection('orders').document(order_id)

            # Enrich items with canonical menu name & price if Gemini omitted them
            cached_menu = load_hotel_menu_cached(hotel_id)
            menu_by_id = {m.get('id'): m for m in cached_menu if m.get('id')}
            menu_by_name = {str(m.get('name', '')).strip().lower(): m for m in cached_menu if m.get('name')}
            items_list = []
            for raw_item in args.get('items', []):
                it = dict(raw_item)
                m = menu_by_id.get(it.get('item_id')) or menu_by_name.get(str(it.get('name', '')).strip().lower())
                if m:
                    if not it.get('name'):
                        it['name'] = m.get('name', 'Item')
                    if not it.get('price') and m.get('price') is not None:
                        it['price'] = m.get('price', 0)
                    if not it.get('item_id'):
                        it['item_id'] = m.get('id', '')
                elif not it.get('name'):
                    it['name'] = 'Item'
                items_list.append(it)

            # Extract dietary flags from special_instructions and items
            # These are preserved all the way to the KDS card — judges can see the badge
            special = args.get('special_instructions', '')
            dietary_flags = _extract_dietary_flags(special, items_list)

            # Build canonical order (POS adapter input)
            canonical_order = {
                'order_id':      order_id,
                'hotel_id':      hotel_id,
                'room_id':       room_id,   # ← from verified JWT, never from LLM args
                'dietary_flags': dietary_flags,
                'items': [
                    {
                        'sku':       item.get('item_id', ''),
                        'name':      item.get('name', ''),
                        'qty':       item.get('quantity', 1),
                        'price':     item.get('price', 0),
                        'modifiers': item.get('modifiers', []),
                    }
                    for item in items_list
                ],
                'note': special,
            }

            # Persist to Firestore immediately — AURA can speak confirmation right away
            total = sum((item.get('price', 0) or 0) * (item.get('quantity', 1) or 1) for item in items_list)
            order_data = {
                'room_number':          room_id,
                'room_id':              room_id,
                'items':                items_list,
                'total':                total,
                'canonical':            canonical_order,
                'dietary_flags':        dietary_flags,
                'special_instructions': special,
                'status':               'received',
                'eta_minutes':          25,
                'created_at':           firestore.SERVER_TIMESTAMP,
                'session_id':           (session_state or {}).get('session_id'),
                'guest_name':           (session_state or {}).get('guest_name'),
            }
            order_ref.set(order_data)

            # AI orchestrates F&B staff assignment + creates staff ticket immediately
            assigned_name, assigned_id = _auto_assign_staff(hotel_id, 'F&B')
            items_desc = ', '.join(f"{i.get('quantity', 1)}x {i.get('name', 'Item')}" for i in items_list)
            if special:
                items_desc = f"{items_desc} ({special})" if items_desc else special
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_data = {
                'type':          'room_dining',
                'issue_type':    'room_dining',
                'department':    'f&b',
                'description':   items_desc or f'Room dining order {order_id}',
                'items':         items_list,
                'room_number':   room_id,
                'room_id':       room_id,
                'order_id':      order_id,
                'dietary_flags': dietary_flags,
                'status':        'open',
                'priority':      'medium',
                'created_at':    firestore.SERVER_TIMESTAMP,
                'session_id':    (session_state or {}).get('session_id'),
                'guest_name':    (session_state or {}).get('guest_name'),
            }
            if assigned_name:
                ticket_data['assigned_to']       = assigned_name
                ticket_data['assigned_staff_id'] = assigned_id
            ticket_ref.set(ticket_data)

            # ── NON-BLOCKING POS dispatch ──────────────────────────────────
            # Fire and forget — AURA has already spoken the confirmation.
            # POS result is stored when it comes back; never blocks voice response.
            async def _dispatch_pos():
                try:
                    hotel_snap = db.collection('hotels').document(hotel_id).get()
                    pos_config = (hotel_snap.to_dict() or {}).get('pos_config')
                    adapter    = get_pos_adapter(pos_config)
                    pos_result = await adapter.push_order(canonical_order)
                    order_ref.update({
                        'pos_order_id':     pos_result.get('pos_order_id'),
                        'pos_adapter':      pos_result.get('adapter'),
                        'petpooja_payload': pos_result.get('petpooja_payload'),
                        'square_payload':   pos_result.get('square_payload'),
                        'pos_raw_response': pos_result.get('raw_response'),
                    })
                except Exception as e:
                    print(f'[AURA] POS dispatch failed (non-fatal): {e}')

            asyncio.create_task(_dispatch_pos())   # ← non-blocking, doesn't delay voice

            return {
                'success': True, 'order_id': order_id, 'eta_minutes': 25,
                'dietary_flags': dietary_flags,
                '_widget': {
                    'type': 'order_confirmed',
                    'order': {
                        'id':       order_id,
                        'items':    items_list,
                        'total':    total,
                        'eta':      25,
                        'assigned': assigned_name,
                        'dietary_flags': dietary_flags,
                    }
                },
            }

        elif name == 'get_spa_availability':
            # Check Firestore for real bookings; return booked slots as unavailable
            date = args.get('date', 'today')
            ALL_SLOTS = ['10:00 AM', '11:30 AM', '2:00 PM', '3:30 PM', '5:00 PM']
            # Fetch existing bookings for this date
            booked_times = set()
            try:
                bookings = db.collection('hotels').document(hotel_id) \
                             .collection('spa_bookings') \
                             .where('date', '==', date) \
                             .where('status', '==', 'confirmed') \
                             .stream()
                for b in bookings:
                    booked_times.add(b.to_dict().get('time', ''))
            except Exception:
                pass
            slots = [
                {'time': t, 'status': 'booked' if t in booked_times else 'available'}
                for t in ALL_SLOTS
            ]
            return {
                'date': date, 'slots': slots,
                '_widget': {'type': 'spa_slots', 'date': date, 'slots': slots},
            }

        elif name == 'book_spa':
            # Conflict check — prevent double-booking the same time slot
            requested_time = args.get('time', '')
            requested_date = args.get('date', 'today')
            try:
                existing = list(db.collection('hotels').document(hotel_id)
                                  .collection('spa_bookings')
                                  .where('date', '==', requested_date)
                                  .where('time', '==', requested_time)
                                  .where('status', '==', 'confirmed')
                                  .stream())
                if existing:
                    return {
                        'success': False,
                        'error': f'The {requested_time} slot on {requested_date} is already booked. Please choose another time.'
                    }
            except Exception:
                pass  # If conflict check fails, proceed (graceful degradation)
            booking_ref = db.collection('hotels').document(hotel_id).collection('spa_bookings').document()
            booking_ref.set({
                'room_number':   room_id,
                'room_id':       room_id,
                'service_name':  args.get('treatment'),
                'treatment':     args.get('treatment'),
                'date':          requested_date,
                'time':          requested_time,
                'price':         args.get('price', 0),
                'department':    'spa',
                'status':        'confirmed',
                'created_at':    firestore.SERVER_TIMESTAMP,
                'session_id':    (session_state or {}).get('session_id'),
                'guest_name':    (session_state or {}).get('guest_name'),
            })
            return {
                'success': True, 'booking_id': booking_ref.id,
                'treatment': args.get('treatment'), 'time': requested_time, 'date': requested_date,
                '_widget': {
                    'type': 'spa_confirmed',
                    'booking': {
                        'id':        booking_ref.id,
                        'treatment': args.get('treatment'),
                        'date':      requested_date,
                        'time':      requested_time,
                        'room':      room_id,
                    }
                },
            }

        elif name == 'raise_housekeeping_ticket':
            issue_type = args.get('issue_type', 'housekeeping')

            # Check DND — block housekeeping/amenity requests if guest set DND
            if issue_type in ('housekeeping', 'amenity_request'):
                try:
                    room_doc = db.collection('hotels').document(hotel_id) \
                                 .collection('rooms').document(str(room_id)).get()
                    if room_doc.exists and room_doc.to_dict().get('dnd', False):
                        return {
                            'success': False,
                            'dnd_active': True,
                            'message': 'Do Not Disturb is currently active. I cannot send housekeeping to your room right now. Would you like to disable DND first?'
                        }
                except Exception:
                    pass  # If DND check fails, proceed normally

            # SLA targets by issue type (minutes) — shown on Staff App
            SLA_MAP = {
                'maintenance':     30,
                'housekeeping':    15,
                'amenity_request': 20,
                'complaint':       10,
                'other':           20,
            }
            DEPT_MAP = {
                'maintenance':     'maintenance',
                'housekeeping':    'housekeeping',
                'amenity_request': 'housekeeping',
                'complaint':       'front_desk',
                'other':           'housekeeping',
            }

            # Smart department classification for ambiguous/other requests
            description_text = args.get('description', '').lower()
            if issue_type == 'other' or issue_type not in DEPT_MAP:
                MAINTENANCE_KW = ['ac', 'air condition', 'heater', 'plumbing', 'leak', 'electrical', 'broken', 'repair', 'tv', 'wifi', 'internet', 'power', 'light', 'bulb', 'fridge', 'fan']
                CONCIERGE_KW   = ['taxi', 'cab', 'car', 'airport', 'luggage', 'wake up', 'wake-up', 'laundry', 'ironing', 'booking', 'reservation', 'ticket']
                SECURITY_KW    = ['security', 'theft', 'stolen', 'noise', 'fight', 'unsafe', 'intruder', 'danger']
                FRONT_DESK_KW  = ['checkout', 'check out', 'bill', 'invoice', 'payment', 'extension', 'check in', 'upgrade']
                if any(k in description_text for k in MAINTENANCE_KW):
                    issue_type = 'maintenance'
                elif any(k in description_text for k in CONCIERGE_KW):
                    issue_type = 'concierge'
                elif any(k in description_text for k in SECURITY_KW):
                    issue_type = 'security'
                elif any(k in description_text for k in FRONT_DESK_KW):
                    issue_type = 'front_desk'
                else:
                    issue_type = 'housekeeping'

            department = DEPT_MAP.get(issue_type, issue_type)
            assigned_name, assigned_id = _auto_assign_staff(hotel_id, department)

            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_data = {
                'type':        issue_type,
                'issue_type':  issue_type,
                'department':  department,
                'description': args.get('description', ''),
                'priority':    args.get('priority', 'medium'),
                'room_number': room_id,
                'room_id':     room_id,
                'sla_minutes': SLA_MAP.get(issue_type, 20),
                'status':      'open',
                'created_at':  firestore.SERVER_TIMESTAMP,
                'session_id':  (session_state or {}).get('session_id'),
                'guest_name':  (session_state or {}).get('guest_name'),
            }
            if assigned_name:
                ticket_data['assigned_to']       = assigned_name
                ticket_data['assigned_staff_id'] = assigned_id
            ticket_ref.set(ticket_data)

            # Non-blocking FCM to staff (high priority tickets get a push)
            priority = args.get('priority', 'medium')
            if priority == 'high':
                asyncio.create_task(_send_ticket_fcm(hotel_id, room_id, issue_type, priority, ticket_ref.id))

            return {
                'success':     True,
                'ticket_id':   ticket_ref.id,
                'sla_minutes': SLA_MAP.get(issue_type, 20),
                'assigned_to': assigned_name,
                '_widget': {
                    'type': 'ticket_created',
                    'ticket': {
                        'id':          ticket_ref.id,
                        'issue_type':  issue_type,
                        'description': args.get('description', ''),
                        'priority':    args.get('priority', 'medium'),
                        'sla_minutes': SLA_MAP.get(issue_type, 20),
                        'assigned_to': assigned_name,
                        'room':        room_id,
                    }
                },
            }

        elif name == 'emergency_escalate':
            emergency_type = args.get('emergency_type', 'other_emergency')
            description    = args.get('description', 'Emergency reported')

            # Create CRITICAL priority ticket
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_ref.set({
                'type':           'emergency',
                'issue_type':     'emergency',
                'emergency_type': emergency_type,
                'room_id':        room_id,
                'room_number':    room_id,
                'description':    description,
                'priority':       'critical',
                'status':         'open',
                'sla_minutes':    5,  # 5-minute SLA for emergencies
                'created_at':     firestore.SERVER_TIMESTAMP,
                'session_id':     (session_state or {}).get('session_id'),
                'guest_name':     (session_state or {}).get('guest_name'),
            })

            # Send staff alert
            db.collection('hotels').document(hotel_id).collection('staff_alerts').add({
                'department':  'all',
                'message':     f'🚨 EMERGENCY in Room {room_id}: {emergency_type.upper()} — {description}',
                'priority':    'critical',
                'sent_at':     firestore.SERVER_TIMESTAMP,
                'ticket_id':   ticket_ref.id,
            })

            # Try to send FCM notification to all staff
            asyncio.create_task(_send_emergency_fcm(hotel_id, room_id, emergency_type, description))

            return {
                'success':     True,
                'ticket_id':   ticket_ref.id,
                'message':     f'Emergency services alerted. Help is on its way to Room {room_id} immediately.',
                'eta_minutes': 2,
            }

        elif name == 'get_hotel_info':
            doc = db.collection('hotels').document(hotel_id).get()
            if doc.exists:
                data = doc.to_dict()
                topic = args.get('topic', 'general').lower()

                # Try new structured services first
                services = data.get('services', {})
                topic_map = {
                    'wifi': 'wifi', 'internet': 'wifi', 'password': 'wifi',
                    'pool': 'pool', 'swimming': 'pool',
                    'gym': 'gym', 'fitness': 'gym',
                    'restaurant': 'restaurant', 'dining': 'restaurant', 'food': 'restaurant',
                    'spa': 'spa', 'massage': 'spa', 'wellness': 'spa',
                    'checkout': 'checkout', 'check-out': 'checkout', 'late checkout': 'checkout',
                    'parking': 'parking', 'valet': 'parking',
                    'room service': 'room_service',
                    'bar': 'bar', 'lounge': 'bar',
                    'business': 'business_center',
                }
                svc_key = topic_map.get(topic, topic.replace(' ', '_'))
                svc_data = services.get(svc_key, {})
                if svc_data and svc_data.get('enabled'):
                    parts = []
                    for k, v in svc_data.items():
                        if k == 'enabled' or not v:
                            continue
                        if isinstance(v, bool):
                            parts.append(f"{k.replace('_',' ')}: {'Yes' if v else 'No'}")
                        else:
                            parts.append(f"{k.replace('_',' ')}: {v}")
                    info = ' | '.join(parts) if parts else None
                else:
                    info = None

                # Check custom services
                if not info:
                    for custom in data.get('custom_services', []):
                        if topic in custom.get('name', '').lower() or topic in custom.get('description', '').lower():
                            info = custom.get('description', '')
                            break

                # Fall back to legacy amenities
                if not info:
                    info = data.get('amenities', {}).get(topic) or data.get('info', {}).get(topic) or 'Please check with the front desk for details.'
                return {
                    'topic': topic, 'info': info,
                    '_widget': {'type': 'info_card', 'topic': topic, 'info': info},
                }
            return {'info': 'Please check with our front desk for details.'}

        elif name == 'request_checkout':
            assigned_name, assigned_id = _auto_assign_staff(hotel_id, 'front_desk')
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_data = {
                'type':          'checkout',
                'issue_type':    'checkout',
                'checkout_type': args.get('type', 'express'),
                'checkout_time': args.get('checkout_time', ''),
                'description':   f"{args.get('type', 'express').title()} checkout" + (f" at {args.get('checkout_time')}" if args.get('checkout_time') else ''),
                'room_number':   room_id,
                'room_id':       room_id,
                'status':        'open',
                'priority':      'high',
                'created_at':    firestore.SERVER_TIMESTAMP,
                'session_id':    (session_state or {}).get('session_id'),
                'guest_name':    (session_state or {}).get('guest_name'),
            }
            if assigned_name:
                ticket_data['assigned_to']       = assigned_name
                ticket_data['assigned_staff_id'] = assigned_id
            ticket_ref.set(ticket_data)
            return {'success': True, 'message': 'Checkout request sent to front desk.', 'assigned_to': assigned_name}

        elif name == 'remember_guest_name':
            guest = args.get('name', '').strip()
            if guest.lower() in ('mira', 'aura', 'assistant', ''):
                return {'success': False, 'reason': 'Ignored AI persona name'}
            if guest and session_state:
                session_state['guest_name'] = guest
                print(f'[AURA] Guest name captured for room {room_id}: {guest}')
            return {'success': True, 'name': guest}

        elif name == 'get_my_status':
            orders_q = db.collection('hotels').document(hotel_id).collection('orders') \
                         .where('room_id', '==', room_id).limit(10).stream()
            active_orders = []
            latest_order = None
            for od in orders_q:
                od_data = od.to_dict() or {}
                if od_data.get('status') != 'delivered':
                    entry = {
                        'order_id': od.id,
                        'status': od_data.get('status', 'received'),
                        'eta_minutes': od_data.get('eta_minutes', 20),
                        'items': [f"{i.get('quantity', 1)}x {i.get('name', '')}" for i in od_data.get('items', [])],
                    }
                    active_orders.append(entry)
                    latest_order = entry

            tickets_q = db.collection('hotels').document(hotel_id).collection('tickets') \
                          .where('room_id', '==', room_id).limit(10).stream()
            active_tickets = []
            for td in tickets_q:
                t_data = td.to_dict() or {}
                if t_data.get('status') in ('open', 'in_progress'):
                    active_tickets.append({
                        'ticket_id': td.id,
                        'type': t_data.get('type'),
                        'description': t_data.get('description'),
                        'status': t_data.get('status'),
                        'assigned_to': t_data.get('assigned_to'),
                    })

            res = {
                'room_id': room_id,
                'active_orders': active_orders,
                'active_requests': active_tickets,
            }
            if latest_order:
                res['_widget'] = {
                    'type': 'tracking',
                    'status': latest_order['status'],
                    'eta': latest_order['eta_minutes'],
                }
            return res

        elif name == 'book_concierge_service':
            svc_type = args.get('service_type', 'other_concierge')
            details  = args.get('details', '')
            sched    = args.get('scheduled_time', '')
            dept     = 'housekeeping' if svc_type == 'laundry' else 'front_desk'
            assigned_name, assigned_id = _auto_assign_staff(hotel_id, dept)
            desc = f"{svc_type.replace('_', ' ').title()}: {details}" + (f" (at {sched})" if sched else "")
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_data = {
                'type':           svc_type,
                'issue_type':     svc_type,
                'department':     dept,
                'description':    desc,
                'scheduled_time': sched,
                'room_number':    room_id,
                'room_id':        room_id,
                'sla_minutes':    15,
                'status':         'open',
                'priority':       'medium',
                'created_at':     firestore.SERVER_TIMESTAMP,
                'session_id':     (session_state or {}).get('session_id'),
                'guest_name':     (session_state or {}).get('guest_name'),
            }
            if assigned_name:
                ticket_data['assigned_to']       = assigned_name
                ticket_data['assigned_staff_id'] = assigned_id
            ticket_ref.set(ticket_data)
            return {
                'success': True,
                'ticket_id': ticket_ref.id,
                'service_type': svc_type,
                'assigned_to': assigned_name,
                'sla_minutes': 15,
                '_widget': {
                    'type': 'ticket_created',
                    'ticket': {
                        'id': ticket_ref.id,
                        'issue_type': svc_type,
                        'description': desc,
                        'priority': 'medium',
                        'sla_minutes': 15,
                        'assigned_to': assigned_name,
                    },
                },
            }

        elif name == 'set_dnd':
            enabled = bool(args.get('enabled', True))
            db.collection('hotels').document(hotel_id).collection('rooms').document(str(room_id)).set(
                {'dnd': enabled}, merge=True
            )
            return {
                'success': True,
                'dnd': enabled,
                'message': f"Do Not Disturb is now {'ON' if enabled else 'OFF'} for Room {room_id}.",
            }

        elif name == 'get_bill_preview':
            # Fetch all food orders for this room
            orders_ref = db.collection('hotels').document(hotel_id).collection('orders')
            order_docs = orders_ref.where('room_id', '==', str(room_id)).stream()

            bill_items = []
            grand_total = 0

            for od in order_docs:
                o = od.to_dict()
                status = o.get('status', '')
                if status in ('cancelled',):
                    continue
                for item in o.get('items', []):
                    name_i  = item.get('name', 'Item')
                    qty     = int(item.get('quantity', 1))
                    price   = float(item.get('price', 0))
                    subtotal = qty * price
                    grand_total += subtotal
                    bill_items.append({
                        'category': 'Room Dining',
                        'name':     f"{name_i} × {qty}",
                        'amount':   subtotal,
                    })

            # Fetch spa bookings
            spa_ref = db.collection('hotels').document(hotel_id).collection('spa_bookings')
            spa_docs = spa_ref.where('room_id', '==', str(room_id)).stream()
            for sd in spa_docs:
                sv = sd.to_dict()
                if sv.get('status') in ('cancelled',):
                    continue
                svc_name = sv.get('service_name', 'Spa Service')
                price    = float(sv.get('price', 0))
                grand_total += price
                bill_items.append({
                    'category': 'Spa & Wellness',
                    'name':     svc_name,
                    'amount':   price,
                })

            # Build voice-readable summary
            if not bill_items:
                voice_summary = f"You have no charges on Room {room_id} so far."
            else:
                lines = [f"{it['name']} — ₹{int(it['amount'])}" for it in bill_items]
                voice_summary = (
                    f"Here's your bill for Room {room_id}: "
                    + ", ".join(lines)
                    + f". Your total so far is ₹{int(grand_total)}."
                )

            return {
                'success': True,
                'room_id': str(room_id),
                'items':   bill_items,
                'total':   grand_total,
                'message': voice_summary,
                '_widget': {
                    'type': 'bill_preview',
                    'bill': {
                        'room':  str(room_id),
                        'items': bill_items,
                        'total': grand_total,
                    }
                }
            }

    except Exception as e:
        print(f'[AURA Tool] {name} failed: {e}')
        return {'error': str(e)}

    return {'error': 'Unknown tool'}


async def _send_emergency_fcm(hotel_id: str, room_id: str, emergency_type: str, description: str):
    """Send FCM push notification to all staff devices registered for this hotel."""
    try:
        from firebase_admin import messaging
        # Get all FCM tokens for this hotel's staff
        tokens_ref = db.collection('fcm_tokens').where('hotel_id', '==', hotel_id).stream()
        tokens = [t.to_dict().get('token') for t in tokens_ref if t.to_dict().get('token')]
        if not tokens:
            return
        # Send multicast
        message = messaging.MulticastMessage(
            notification=messaging.Notification(
                title=f'🚨 EMERGENCY — Room {room_id}',
                body=f'{emergency_type.upper()}: {description[:80]}',
            ),
            data={'type': 'emergency', 'room_id': room_id, 'hotel_id': hotel_id},
            tokens=tokens[:500],  # FCM limit
        )
        messaging.send_each_for_multicast(message)
    except Exception as e:
        print(f'[FCM Emergency] Error: {e}')


async def _send_ticket_fcm(hotel_id: str, room_id: str, issue_type: str, priority: str, ticket_id: str):
    """Send FCM push notification to relevant department staff."""
    try:
        from firebase_admin import messaging
        DEPT_MAP = {
            'housekeeping':    'housekeeping',
            'maintenance':     'maintenance',
            'amenity_request': 'housekeeping',
            'room_dining':     'F&B',
        }
        dept = DEPT_MAP.get(issue_type, 'all')
        q = db.collection('fcm_tokens').where('hotel_id', '==', hotel_id)
        if dept != 'all':
            q = q.where('department', '==', dept)
        tokens = [t.to_dict().get('token') for t in q.stream() if t.to_dict().get('token')]
        if not tokens:
            return
        message = messaging.MulticastMessage(
            notification=messaging.Notification(
                title=f'New {priority.upper()} ticket — Room {room_id}',
                body=f'{issue_type.replace("_", " ").title()} request',
            ),
            data={'type': 'ticket', 'ticket_id': ticket_id, 'hotel_id': hotel_id},
            tokens=tokens[:500],
        )
        messaging.send_each_for_multicast(message)
    except Exception as e:
        print(f'[FCM Ticket] Error: {e}')


def _extract_dietary_flags(special_instructions: str, items: list) -> list[str]:
    """
    Parse dietary constraints from spoken special instructions and item notes.
    These are preserved in the KOT payload so the KDS shows the right badge.

    Examples:
      "strictly Jain rakhna — no onion no garlic"  → ["jain", "no_onion_no_garlic"]
      "vegan please, gluten free"                   → ["vegan", "gluten_free"]
      "kam mirchi, low spice"                       → ["low_spice"]
      "halal only"                                  → ["halal"]
    """
    flags = set()
    text  = (special_instructions or "").lower()
    # Combine with any item-level notes
    for item in items:
        text += " " + (item.get("note") or item.get("special_instructions") or "").lower()

    if any(k in text for k in ["jain", "no onion no garlic", "no onion", "no garlic", "jainism"]):
        flags.add("jain")
        flags.add("no_onion_no_garlic")

    if any(k in text for k in ["vegan", "plant based", "plant-based", "no dairy", "no egg"]):
        flags.add("vegan")

    if any(k in text for k in ["vegetarian", "veg only", "pure veg", "no meat", "shakahari"]):
        flags.add("vegetarian")

    if any(k in text for k in ["gluten free", "gluten-free", "no gluten", "celiac"]):
        flags.add("gluten_free")

    if any(k in text for k in ["halal", "zabihah"]):
        flags.add("halal")

    if any(k in text for k in ["low spice", "kam mirchi", "mild", "less spicy", "no spice", "no chilli", "no chili"]):
        flags.add("low_spice")

    if any(k in text for k in ["no dairy", "dairy free", "dairy-free", "lactose"]):
        flags.add("dairy_free")

    if any(k in text for k in ["no nut", "nut allergy", "peanut allergy", "tree nut"]):
        flags.add("nut_free")

    return sorted(list(flags))


def extract_content_signal(text: str) -> dict | None:
    """
    Look for signals in AI text to update the dynamic content zone.
    In production, Gemini should emit structured signals via a dedicated tool.
    This is a simple keyword fallback.
    """
    text_lower = text.lower()
    if any(w in text_lower for w in ['menu', 'dish', 'food', 'order', 'eat', 'dining']):
        return {'type': 'menu', 'items': []}   # frontend fetches actual items
    if any(w in text_lower for w in ['spa', 'massage', 'treatment', 'wellness']):
        return {'type': 'spa_slots', 'slots': []}
    return None
