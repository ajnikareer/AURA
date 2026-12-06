"""
/ws/kds-voice — Gemini Live Kitchen AI WebSocket
─────────────────────────────────────────────────
Real-time voice assistant for kitchen staff.
Uses KITCHEN_AGENT definition — isolated from guest and admin agents.

Audio flow:
  KDS screen ──PCM audio──► FastAPI ──audio──► Gemini Live
  KDS screen ◄─PCM audio──  FastAPI ◄─audio──  Gemini Live

Tool execution:
  Gemini calls kitchen tools (bump, 86, get_pending) → FastAPI executes → Firestore updated
  Result sent back to Gemini → Gemini speaks the confirmation
"""

import os, json, asyncio, base64
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from typing import Optional
from google import genai
from google.genai import types
from firebase_admin import firestore

from agents.kitchen import KITCHEN_AGENT
from pos import get_pos_adapter

router = APIRouter()
db     = firestore.client()

live_client = genai.Client(
    api_key=os.getenv("GOOGLE_API_KEY"),
    http_options={"api_version": "v1beta"},
)


@router.websocket("/ws/kds-voice")
async def kds_voice_websocket(
    ws: WebSocket,
    hotel_id: str = Query(default="demo-hotel"),
    token: Optional[str] = Query(default=None),   # staff auth token (future: Firebase ID token)
):
    await ws.accept()

    # Load hotel context for system prompt
    hotel_config     = await _load_hotel_config(hotel_id)
    pending_orders   = _fetch_active_orders(hotel_id)
    pending_count    = len(pending_orders)

    system_prompt = KITCHEN_AGENT.build_system_prompt(
        hotel_name    = hotel_config.get("hotel_name", "The Grand Hotel"),
        pending_count = pending_count,
        s             = "s" if pending_count != 1 else "",
    )

    live_config = KITCHEN_AGENT.gemini_live_config(system_prompt)
    gemini_task = None

    try:
        async with live_client.aio.live.connect(
            model  = KITCHEN_AGENT.model,
            config = live_config,
        ) as gemini_session:

            # Trigger greeting
            await gemini_session.send(input="[KITCHEN_SESSION_START]", end_of_turn=True)

            async def receive_from_gemini():
                while True:
                    async for response in gemini_session.receive():
                        sc = getattr(response, "server_content", None)
                        if sc:
                            if getattr(sc, "interrupted", False):
                                await ws.send_json({"type": "interrupted"})

                            in_tx = getattr(sc, "input_transcription", None)
                            if in_tx and getattr(in_tx, "text", None):
                                await ws.send_json({"type": "transcript", "role": "user", "text": in_tx.text, "partial": True})

                            out_tx = getattr(sc, "output_transcription", None)
                            if out_tx and getattr(out_tx, "text", None):
                                await ws.send_json({"type": "transcript", "role": "assistant", "text": out_tx.text, "partial": True})

                            # ── Audio response → KDS screen ───────────────────────
                            if getattr(sc, "model_turn", None):
                                for part in sc.model_turn.parts:
                                    if hasattr(part, "inline_data") and part.inline_data:
                                        audio_b64 = base64.b64encode(part.inline_data.data).decode()
                                        await ws.send_json({"type": "audio_chunk", "audio_b64": audio_b64})

                                    if hasattr(part, "text") and part.text and not getattr(part, "thought", False):
                                        await ws.send_json({"type": "transcript", "role": "assistant", "text": part.text})

                        # ── Tool call → execute → return result ───────────────
                        if response.tool_call:
                            fn_responses = await _handle_tool_call(response.tool_call, hotel_id)
                            await gemini_session.send_tool_response(function_responses=fn_responses)

                        if sc and getattr(sc, "turn_complete", False):
                            await ws.send_json({"type": "audio_done"})

            gemini_task = asyncio.create_task(receive_from_gemini())

            # ── Main loop: receive audio from KDS ─────────────────────────
            while True:
                raw = await ws.receive_text()
                data = json.loads(raw)
                msg_type = data.get("type")

                if msg_type == "audio_chunk":
                    audio_data = base64.b64decode(data["audio_b64"])
                    await gemini_session.send_realtime_input(
                        audio=types.Blob(data=audio_data, mime_type="audio/pcm;rate=16000")
                    )

                elif msg_type == "text_message":
                    # Text fallback (for testing without mic)
                    text = data.get("text", "")
                    await ws.send_json({"type": "transcript", "role": "user", "text": text})
                    await gemini_session.send(input=text, end_of_turn=True)

                elif msg_type == "end_of_turn":
                    await gemini_session.send_realtime_input(audio_stream_end=True)

                elif msg_type == "barge_in":
                    await ws.send_json({"type": "barge_in_ack"})

                elif msg_type == "ping":
                    await ws.send_json({"type": "pong"})

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[KDS Voice] Error: {e}")
        try:
            await ws.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
    finally:
        if gemini_task:
            gemini_task.cancel()


# ── Tool call handler ─────────────────────────────────────────────────────────

async def _handle_tool_call(tool_call, hotel_id: str) -> list:
    results = []
    for fc in tool_call.function_calls:
        result = await _execute_kitchen_tool(fc.name, dict(fc.args or {}), hotel_id)
        results.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
    return results


async def _execute_kitchen_tool(name: str, args: dict, hotel_id: str) -> dict:
    try:
        if name == "get_pending_orders":
            status_filter = args.get("status", "all")
            orders = _fetch_active_orders(hotel_id, status_filter)
            return {
                "count":  len(orders),
                "orders": [
                    {
                        "id":          o["id"],
                        "short_id":    o["id"][-6:].upper(),
                        "room":        o.get("room_number") or o.get("room_id", "?"),
                        "status":      o.get("status", "received"),
                        "item_count":  len(o.get("items", [])),
                        "items":       [i.get("name") for i in o.get("items", [])],
                        "elapsed_min": _elapsed_minutes(o.get("created_at")),
                    }
                    for o in orders
                ]
            }

        elif name == "get_order_detail":
            order_id_partial = (args.get("order_id") or "").strip().upper()
            if not order_id_partial:
                return {"error": "Please specify an order ID or room number."}
            orders = _fetch_active_orders(hotel_id)
            match = next(
                (o for o in orders if order_id_partial in o["id"].upper() or order_id_partial in o["id"][-6:].upper()),
                None
            )
            if not match:
                return {"error": f"Order {order_id_partial} not found in active queue"}
            return {
                "id":           match["id"],
                "room":         match.get("room_number") or match.get("room_id", "?"),
                "status":       match.get("status"),
                "elapsed_min":  _elapsed_minutes(match.get("created_at")),
                "items":        match.get("items", []),
                "note":         match.get("special_instructions", ""),
            }

        elif name == "bump_order":
            order_id_partial = (args.get("order_id") or "").strip().upper()
            if not order_id_partial:
                return {"error": "Please specify an order ID or room number."}
            orders = _fetch_active_orders(hotel_id)
            match = next(
                (o for o in orders if order_id_partial in o["id"].upper() or order_id_partial in o["id"][-6:].upper()),
                None
            )
            if not match:
                return {"error": f"Order {order_id_partial} not found"}
            _update_order_status(hotel_id, match["id"], "ready", args.get("note", ""))
            return {
                "success":  True,
                "order_id": match["id"],
                "room":     match.get("room_number") or match.get("room_id"),
                "message":  f"Order {match['id'][-6:].upper()} marked ready. Runner dispatched to Room {match.get('room_number') or match.get('room_id')}."
            }

        elif name == "mark_item_preparing":
            order_id_partial = (args.get("order_id") or "").strip().upper()
            if not order_id_partial:
                return {"error": "Please specify an order ID or room number."}
            orders = _fetch_active_orders(hotel_id)
            match = next(
                (o for o in orders if order_id_partial in o["id"].upper() or order_id_partial in o["id"][-6:].upper()),
                None
            )
            if not match:
                return {"error": f"Order {order_id_partial} not found"}
            _update_order_status(hotel_id, match["id"], "preparing")
            return {"success": True, "order_id": match["id"], "status": "preparing"}

        elif name == "mark_item_ready":
            # Mark a specific named item as ready within an order
            order_id_partial = (args.get("order_id") or "").strip().upper()
            if not order_id_partial:
                return {"error": "Please specify an order ID or room number."}
            item_name        = (args.get("item_name") or "").lower()
            orders = _fetch_active_orders(hotel_id)
            match = next(
                (o for o in orders if order_id_partial in o["id"].upper() or order_id_partial in o["id"][-6:].upper()),
                None
            )
            if not match:
                return {"error": f"Order {order_id_partial} not found"}
            # Mark the matching item as prepared in Firestore
            items = match.get("items", [])
            for item in items:
                if item_name in (item.get("name", "")).lower():
                    item["prepared"] = True
            db.collection("hotels").document(hotel_id) \
              .collection("orders").document(match["id"]) \
              .update({"items": items})
            return {"success": True, "item": item_name, "order_id": match["id"]}

        elif name == "mark_item_oos":
            item_name = args.get("item_name", "")
            item_sku  = args.get("item_sku", "")
            reason    = args.get("reason", "")
            # Update Firestore menu
            _mark_menu_oos(hotel_id, item_sku or item_name, available=False, item_name=item_name)
            return {
                "success":   True,
                "item":      item_name,
                "message":   f"{item_name} is 86'd. Guest AI updated — guests can no longer order this item.",
                "reason":    reason,
            }

        elif name == "restock_item":
            item_name = args.get("item_name", "")
            item_sku  = args.get("item_sku", "")
            _mark_menu_oos(hotel_id, item_sku or item_name, available=True, item_name=item_name)
            return {
                "success": True,
                "item":    item_name,
                "message": f"{item_name} is back on the menu. Guest AI will offer it again.",
            }

        elif name == "get_oos_items":
            try:
                docs = db.collection("hotels").document(hotel_id) \
                         .collection("menu") \
                         .where("available", "==", False).stream()
                items = [{"name": d.to_dict().get("name"), "sku": d.id} for d in docs]
                return {"count": len(items), "items": items}
            except Exception as e:
                return {"error": str(e)}

    except Exception as e:
        print(f"[Kitchen Tool] {name} failed: {e}")
        return {"error": str(e)}

    return {"error": f"Unknown tool: {name}"}


# ── Firestore helpers ─────────────────────────────────────────────────────────

async def _load_hotel_config(hotel_id: str) -> dict:
    try:
        snap = db.collection("hotels").document(hotel_id).get()
        if snap.exists:
            return snap.to_dict()
    except Exception as e:
        print(f"[KDS Voice] Hotel config load failed: {e}")
    return {"hotel_name": "The Grand Hotel"}


def _fetch_active_orders(hotel_id: str, status_filter: str = "all") -> list[dict]:
    try:
        ref = db.collection("hotels").document(hotel_id).collection("orders")
        if status_filter == "all":
            docs = ref.where("status", "in", ["received", "preparing"]).stream()
        else:
            docs = ref.where("status", "==", status_filter).stream()
        return [{"id": d.id, **d.to_dict()} for d in docs]
    except Exception as e:
        print(f"[KDS Voice] Fetch orders failed: {e}")
        return []


def _update_order_status(hotel_id: str, order_id: str, status: str, note: str = ""):
    try:
        update = {"status": status, "updated_at": firestore.SERVER_TIMESTAMP}
        if note:
            update["kitchen_note"] = note
        db.collection("hotels").document(hotel_id) \
          .collection("orders").document(order_id).update(update)

        # Update linked ticket
        tickets = db.collection("hotels").document(hotel_id) \
                    .collection("tickets") \
                    .where("order_id", "==", order_id).stream()
        ticket_status = "resolved" if status in ("ready", "delivered") else "in_progress"
        for t in tickets:
            t.reference.update({"status": ticket_status, "updated_at": firestore.SERVER_TIMESTAMP})
    except Exception as e:
        print(f"[KDS Voice] Update order failed: {e}")


def _mark_menu_oos(hotel_id: str, item_key: str, available: bool, item_name: str = ""):
    try:
        menu_ref = db.collection("hotels").document(hotel_id).collection("menu")
        # Try matching by SKU/ID
        matches = menu_ref.where("sku", "==", item_key).stream()
        updated = False
        for doc in matches:
            doc.reference.update({"available": available, "oos_at": firestore.SERVER_TIMESTAMP if not available else None})
            updated = True
        # Try matching by name (case-insensitive search not available in Firestore, so we scan)
        if not updated and item_name:
            for doc in menu_ref.stream():
                data = doc.to_dict()
                if item_name.lower() in (data.get("name") or "").lower():
                    doc.reference.update({"available": available, "oos_at": firestore.SERVER_TIMESTAMP if not available else None})
                    updated = True
        # Fallback: try doc ID
        if not updated:
            menu_ref.document(item_key).update({"available": available})
    except Exception as e:
        print(f"[KDS Voice] Mark OOS failed: {e}")


def _elapsed_minutes(created_at) -> float:
    if not created_at:
        return 0.0
    try:
        from datetime import datetime, timezone
        ts = created_at.ToDatetime() if hasattr(created_at, "ToDatetime") else \
             created_at.toDate() if hasattr(created_at, "toDate") else created_at
        if hasattr(ts, "timestamp"):
            elapsed = (datetime.now(timezone.utc).timestamp() - ts.timestamp())
        else:
            elapsed = 0.0
        return round(elapsed / 60, 1)
    except Exception:
        return 0.0
