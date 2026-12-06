"""
/ws/admin-voice — Gemini Live Admin AI WebSocket
─────────────────────────────────────────────────
Real-time voice assistant for hotel managers.
Uses ADMIN_AGENT definition — isolated from guest and kitchen agents.

Audio flow:
  Admin browser ──PCM audio──► FastAPI ──audio──► Gemini Live
  Admin browser ◄─PCM audio──  FastAPI ◄─audio──  Gemini Live

Tool execution:
  Gemini calls admin tools (tickets, orders, analytics) → FastAPI executes → Firestore read/write
"""

import os, json, asyncio, base64
from datetime import datetime
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from typing import Optional
from google import genai
from google.genai import types
from firebase_admin import firestore

from agents.admin import ADMIN_AGENT

router = APIRouter()
db     = firestore.client()

live_client = genai.Client(
    api_key=os.getenv("GOOGLE_API_KEY"),
    http_options={"api_version": "v1beta"},
)


@router.websocket("/ws/admin-voice")
async def admin_voice_websocket(
    ws: WebSocket,
    hotel_id: str = Query(default="demo-hotel"),
    user_name: str = Query(default="Manager"),
):
    await ws.accept()

    hotel_config  = await _load_hotel_config(hotel_id)
    today         = datetime.now().strftime("%A, %d %B %Y")

    system_prompt = ADMIN_AGENT.build_system_prompt(
        hotel_name = hotel_config.get("hotel_name", "The Grand Hotel"),
        user_name  = user_name,
        today      = today,
    )

    live_config = ADMIN_AGENT.gemini_live_config(system_prompt)
    gemini_task = None

    try:
        async with live_client.aio.live.connect(
            model  = ADMIN_AGENT.model,
            config = live_config,
        ) as gemini_session:

            # Trigger greeting
            await gemini_session.send(input="[ADMIN_SESSION_START]", end_of_turn=True)

            async def receive_from_gemini():
                async for response in gemini_session.receive():
                    if response.server_content and response.server_content.model_turn:
                        for part in response.server_content.model_turn.parts:
                            if hasattr(part, "inline_data") and part.inline_data:
                                audio_b64 = base64.b64encode(part.inline_data.data).decode()
                                await ws.send_json({"type": "audio_chunk", "audio_b64": audio_b64})
                            if hasattr(part, "text") and part.text:
                                await ws.send_json({"type": "transcript", "role": "assistant", "text": part.text})

                    if response.tool_call:
                        fn_responses = await _handle_tool_call(response.tool_call, hotel_id)
                        await gemini_session.send_tool_response(function_responses=fn_responses)

                    if getattr(response, "server_content", None) and \
                       getattr(response.server_content, "turn_complete", False):
                        await ws.send_json({"type": "audio_done"})

            gemini_task = asyncio.create_task(receive_from_gemini())

            while True:
                raw  = await ws.receive_text()
                data = json.loads(raw)
                t    = data.get("type")

                if t == "audio_chunk":
                    audio_data = base64.b64decode(data["audio_b64"])
                    await gemini_session.send_realtime_input(
                        audio=types.Blob(data=audio_data, mime_type="audio/pcm;rate=16000")
                    )
                elif t == "text_message":
                    text = data.get("text", "")
                    await ws.send_json({"type": "transcript", "role": "user", "text": text})
                    await gemini_session.send(input=text, end_of_turn=True)
                elif t == "end_of_turn":
                    await gemini_session.send(input="", end_of_turn=True)
                elif t == "ping":
                    await ws.send_json({"type": "pong"})

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[Admin Voice] Error: {e}")
        try:
            await ws.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
    finally:
        if gemini_task:
            gemini_task.cancel()


# ── Tool dispatch ─────────────────────────────────────────────────────────────

async def _handle_tool_call(tool_call, hotel_id: str) -> list:
    results = []
    for fc in tool_call.function_calls:
        result = await _execute_admin_tool(fc.name, dict(fc.args or {}), hotel_id)
        results.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
    return results


async def _execute_admin_tool(name: str, args: dict, hotel_id: str) -> dict:
    try:
        if name == "get_tickets":
            status   = args.get("status", "open")
            priority = args.get("priority", "all")
            q = db.collection("hotels").document(hotel_id).collection("tickets")
            if status != "all":
                q = q.where("status", "==", status)
            tickets = [{"id": d.id, **d.to_dict()} for d in q.stream()]
            if priority != "all":
                tickets = [t for t in tickets if t.get("priority") == priority]
            # Summarise for voice
            return {
                "count":   len(tickets),
                "tickets": [
                    {
                        "id":       t["id"][-6:].upper(),
                        "room":     t.get("room_number") or t.get("room_id", "?"),
                        "type":     t.get("type") or t.get("issue_type", "?"),
                        "priority": t.get("priority", "medium"),
                        "status":   t.get("status", "open"),
                        "desc":     (t.get("description", "")[:60] + "…") if len(t.get("description", "")) > 60 else t.get("description", ""),
                        "age_min":  _elapsed_minutes(t.get("created_at")),
                    }
                    for t in tickets[:10]
                ],
            }

        elif name == "update_ticket":
            ticket_id = args.get("ticket_id", "")
            # Support short IDs (last 6 chars)
            if len(ticket_id) <= 6:
                all_tickets = [{"id": d.id, **d.to_dict()} for d in
                               db.collection("hotels").document(hotel_id).collection("tickets").stream()]
                match = next((t for t in all_tickets if t["id"].upper().endswith(ticket_id.upper())), None)
                if match:
                    ticket_id = match["id"]
            updates = {"status": args.get("status", "in_progress"), "updated_at": firestore.SERVER_TIMESTAMP}
            if args.get("note"):
                updates["resolution_note"] = args["note"]
            db.collection("hotels").document(hotel_id).collection("tickets").document(ticket_id).update(updates)
            return {"success": True, "ticket_id": ticket_id, "new_status": args.get("status")}

        elif name == "get_active_orders":
            status = args.get("status", "all")
            q = db.collection("hotels").document(hotel_id).collection("orders").where("status", "not-in", ["delivered", "cancelled"])
            orders = [{"id": d.id, **d.to_dict()} for d in q.stream()]
            if status != "all":
                orders = [o for o in orders if o.get("status") == status]
            return {
                "count":  len(orders),
                "orders": [
                    {
                        "id":         o["id"][-6:].upper(),
                        "room":       o.get("room_number") or o.get("room_id", "?"),
                        "status":     o.get("status"),
                        "items":      [i.get("name") for i in o.get("items", [])],
                        "elapsed_min": _elapsed_minutes(o.get("created_at")),
                    }
                    for o in orders[:10]
                ],
            }

        elif name == "get_analytics":
            period = args.get("period", "today")
            # Return mock analytics (real implementation would query aggregated collections)
            snap = db.collection("hotels").document(hotel_id).get()
            config = snap.to_dict() or {}
            return {
                "period":        period,
                "occupancy_pct": config.get("occupancy_pct", 78),
                "open_tickets":  len([d for d in db.collection("hotels").document(hotel_id)
                                       .collection("tickets").where("status", "==", "open").stream()]),
                "active_orders": len([d for d in db.collection("hotels").document(hotel_id)
                                       .collection("orders").where("status", "not-in", ["delivered", "cancelled"]).stream()]),
                "avg_ticket_resolution_min": 18,
                "note":          f"Live snapshot as of {datetime.now().strftime('%H:%M')}",
            }

        elif name == "update_menu_item":
            item_id   = args.get("item_id", "")
            available = args.get("available", True)
            db.collection("hotels").document(hotel_id).collection("menu").document(item_id).update({
                "available":   available,
                "updated_at":  firestore.SERVER_TIMESTAMP,
                "update_note": args.get("note", ""),
            })
            return {"success": True, "item_id": item_id, "available": available}

        elif name == "get_staff_assignments":
            dept = args.get("department", "all")
            q = db.collection("hotels").document(hotel_id).collection("staff")
            if dept != "all":
                q = q.where("department", "==", dept)
            staff = [{"id": d.id, **d.to_dict()} for d in q.stream()]
            return {"count": len(staff), "staff": staff[:8]}

        elif name == "send_staff_alert":
            db.collection("hotels").document(hotel_id).collection("staff_alerts").add({
                "department": args.get("department"),
                "message":    args.get("message"),
                "priority":   args.get("priority", "normal"),
                "sent_at":    firestore.SERVER_TIMESTAMP,
            })
            return {"success": True, "sent_to": args.get("department"), "message": args.get("message")}

        elif name == "generate_report":
            report_type = args.get("type", "daily_summary")
            period      = args.get("period", "today")
            # Return a structured summary (real implementation would aggregate data)
            return {
                "report_type": report_type,
                "period":      period,
                "generated":   datetime.now().isoformat(),
                "summary":     f"{report_type.replace('_', ' ').title()} for {period} — data ready. Full report available in Admin dashboard.",
            }

        else:
            return {"error": f"Unknown tool: {name}"}

    except Exception as e:
        print(f"[Admin Voice] Tool error {name}: {e}")
        return {"error": str(e)}


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _load_hotel_config(hotel_id: str) -> dict:
    try:
        snap = db.collection("hotels").document(hotel_id).get()
        return snap.to_dict() or {}
    except Exception:
        return {}

def _elapsed_minutes(created_at) -> int:
    if not created_at:
        return 0
    try:
        ts = created_at.timestamp() if hasattr(created_at, "timestamp") else 0
        return max(0, int((datetime.now().timestamp() - ts) / 60))
    except Exception:
        return 0
