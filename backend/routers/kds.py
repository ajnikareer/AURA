"""
KDS Router
──────────
WebSocket /ws/kds          — Live order feed to KDS screen (Firestore → push)
POST /api/kds/webhook/order-ready   — POS webhook: order marked ready
POST /api/kds/webhook/item-oos      — POS webhook: item out-of-stock (86'd)
  → Updates Firestore menu item available=False
  → Gemini AI picks up the change on next menu load → refuses OOS item in real time
POST /api/kds/order/{order_id}/status  — Staff bumps order status (KDS UI)
GET  /api/kds/orders                   — Active KDS orders for hotel
"""

import os, json, asyncio
from typing import Optional
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException, Query, Header
from pydantic import BaseModel
from firebase_admin import firestore

router    = APIRouter()   # REST routes — mounted with prefix /api
ws_router = APIRouter()   # WebSocket routes — mounted without prefix
db        = firestore.client()

# Active KDS WebSocket connections per hotel: { hotel_id: [ws1, ws2, ...] }
_kds_connections: dict[str, list[WebSocket]] = {}


# ── WebSocket: live order feed ────────────────────────────────────────────────

@ws_router.websocket("/ws/kds")
async def kds_websocket(
    ws: WebSocket,
    hotel_id: str = Query(...),
    token: Optional[str] = Query(None),   # staff auth token (Firebase ID token)
):
    await ws.accept()

    if hotel_id not in _kds_connections:
        _kds_connections[hotel_id] = []
    _kds_connections[hotel_id].append(ws)

    # Send current active orders on connect
    try:
        active_orders = _fetch_active_orders(hotel_id)
        await ws.send_json({"type": "initial_orders", "orders": active_orders})

        # Keep alive — Firestore real-time handled via webhooks/polling on client
        while True:
            try:
                msg = await asyncio.wait_for(ws.receive_text(), timeout=30.0)
                data = json.loads(msg)
                await _handle_kds_message(data, hotel_id, ws)
            except asyncio.TimeoutError:
                await ws.send_json({"type": "ping"})

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[KDS WS] Error: {e}")
    finally:
        if hotel_id in _kds_connections:
            _kds_connections[hotel_id] = [
                c for c in _kds_connections[hotel_id] if c is not ws
            ]


async def _handle_kds_message(data: dict, hotel_id: str, ws: WebSocket):
    """Handle messages from KDS client (order bumps, 86 etc.)."""
    msg_type = data.get("type")

    if msg_type == "bump_order":
        order_id  = data.get("order_id")
        new_status = data.get("status", "ready")
        _update_order_status(hotel_id, order_id, new_status)
        await _broadcast_hotel(hotel_id, {
            "type":     "order_updated",
            "order_id": order_id,
            "status":   new_status,
        })

    elif msg_type == "bump_item":
        order_id = data.get("order_id")
        item_sku  = data.get("item_sku")
        _mark_item_done(hotel_id, order_id, item_sku)
        await _broadcast_hotel(hotel_id, {
            "type":     "item_bumped",
            "order_id": order_id,
            "item_sku": item_sku,
        })

    elif msg_type == "mark_oos":
        item_sku = data.get("item_sku")
        _mark_menu_oos(hotel_id, item_sku)
        await _broadcast_hotel(hotel_id, {
            "type":     "item_oos",
            "item_sku": item_sku,
        })


async def _broadcast_hotel(hotel_id: str, payload: dict):
    """Broadcast a JSON message to all KDS screens for a hotel."""
    conns = _kds_connections.get(hotel_id, [])
    dead  = []
    for ws in conns:
        try:
            await ws.send_json(payload)
        except Exception:
            dead.append(ws)
    _kds_connections[hotel_id] = [c for c in conns if c not in dead]


# ── Webhook: POS → AURA (order status update) ─────────────────────────────────

class OrderReadyWebhook(BaseModel):
    hotel_id:   str
    order_id:   str
    pos_ref:    Optional[str] = None
    status:     str = "ready"
    adapter:    str = "mock"


@router.post("/kds/webhook/order-ready")
async def order_ready_webhook(body: OrderReadyWebhook):
    """
    Called by POS (or mock) when an order is ready for pickup.
    Updates Firestore order status and pushes to KDS screens.
    """
    _update_order_status(body.hotel_id, body.order_id, body.status)

    await _broadcast_hotel(body.hotel_id, {
        "type":     "order_ready",
        "order_id": body.order_id,
        "pos_ref":  body.pos_ref,
        "adapter":  body.adapter,
    })

    return {"success": True, "order_id": body.order_id}


# ── Webhook: POS → AURA (item 86'd / Out of Stock) ───────────────────────────

class ItemOOSWebhook(BaseModel):
    hotel_id:    str
    item_sku:    str
    item_name:   Optional[str] = None
    available:   bool = False    # False = OOS, True = back in stock
    adapter:     str = "mock"


@router.post("/kds/webhook/item-oos")
async def item_oos_webhook(body: ItemOOSWebhook):
    """
    Called when kitchen marks an item out-of-stock (86'd) in the POS.
    1. Updates Firestore menu item → available = False
    2. Pushes to all KDS screens
    3. Gemini AI will read updated menu on next guest order attempt → refuses item

    This is the core of the bi-directional POS ↔ AURA AI sync.
    """
    _mark_menu_oos(body.hotel_id, body.item_sku, available=body.available)

    # Push real-time update to all KDS screens
    await _broadcast_hotel(body.hotel_id, {
        "type":      "item_oos_update",
        "item_sku":  body.item_sku,
        "item_name": body.item_name,
        "available": body.available,
        "adapter":   body.adapter,
    })

    action = "back in stock" if body.available else "marked OUT OF STOCK (86'd)"
    return {
        "success":   True,
        "item_sku":  body.item_sku,
        "available": body.available,
        "message":   f"Item {body.item_sku} {action}. AI menu updated.",
    }


# ── REST: order status bump from KDS UI ──────────────────────────────────────

class OrderStatusUpdate(BaseModel):
    status:   str   # "preparing" | "ready" | "delivered" | "cancelled"
    note:     Optional[str] = None


@router.put("/kds/order/{order_id}/status")
async def update_order_status_rest(
    order_id: str,
    body: OrderStatusUpdate,
    hotel_id: str = Query(...),
):
    _update_order_status(hotel_id, order_id, body.status)
    await _broadcast_hotel(hotel_id, {
        "type":     "order_updated",
        "order_id": order_id,
        "status":   body.status,
        "note":     body.note,
    })
    return {"success": True, "order_id": order_id, "status": body.status}


@router.get("/kds/orders")
async def get_kds_orders(hotel_id: str = Query(...)):
    """Active orders for KDS screen (called on initial load)."""
    orders = _fetch_active_orders(hotel_id)
    return {"orders": orders, "count": len(orders)}


class POSTestRequest(BaseModel):
    provider: str = "mock"
    hotel_id: Optional[str] = None
    config: Optional[dict] = None


@router.post("/kds/test-connection")
async def test_pos_connection(body: POSTestRequest):
    """Test POS adapter configuration from Admin Settings."""
    try:
        from pos import get_pos_adapter
        cfg = dict(body.config or {})
        cfg["provider"] = body.provider
        adapter = get_pos_adapter(cfg)
        return {
            "ok": True,
            "provider": body.provider,
            "adapter": type(adapter).__name__,
            "message": f"{body.provider.title()} adapter initialized successfully",
        }
    except Exception as e:
        return {"ok": False, "provider": body.provider, "message": str(e)}


# ── Firestore helpers ─────────────────────────────────────────────────────────

def _fetch_active_orders(hotel_id: str) -> list[dict]:
    try:
        docs = (
            db.collection("hotels").document(hotel_id)
              .collection("orders")
              .where("status", "in", ["received", "preparing"])
              .order_by("created_at")
              .stream()
        )
        return [{"id": d.id, **d.to_dict()} for d in docs]
    except Exception as e:
        print(f"[KDS] Fetch orders failed: {e}")
        return []


def _update_order_status(hotel_id: str, order_id: str, status: str):
    try:
        db.collection("hotels").document(hotel_id) \
          .collection("orders").document(order_id) \
          .update({"status": status, "updated_at": firestore.SERVER_TIMESTAMP})

        # Update linked ticket if any
        tickets = (
            db.collection("hotels").document(hotel_id)
              .collection("tickets")
              .where("order_id", "==", order_id)
              .stream()
        )
        ticket_status = "resolved" if status in ("ready", "on_the_way", "delivering", "delivered") else "in_progress"
        for t in tickets:
            upd = {"status": ticket_status, "updated_at": firestore.SERVER_TIMESTAMP}
            if ticket_status == "resolved":
                upd["resolved_at"] = firestore.SERVER_TIMESTAMP
            t.reference.update(upd)
    except Exception as e:
        print(f"[KDS] Update order status failed: {e}")


def _mark_item_done(hotel_id: str, order_id: str, item_sku: str):
    """Mark a specific item as prepared within an order."""
    try:
        order_ref = (
            db.collection("hotels").document(hotel_id)
              .collection("orders").document(order_id)
        )
        snap = order_ref.get()
        if snap.exists:
            order = snap.to_dict()
            items = order.get("items", [])
            for item in items:
                if item.get("item_id") == item_sku or item.get("sku") == item_sku:
                    item["prepared"] = True
            order_ref.update({"items": items})
    except Exception as e:
        print(f"[KDS] Mark item done failed: {e}")


def _mark_menu_oos(hotel_id: str, item_sku: str, available: bool = False):
    """
    Set menu item available flag in Firestore.
    Gemini AI loads menu fresh on each order → will refuse OOS item.
    """
    try:
        menu_ref = (
            db.collection("hotels").document(hotel_id)
              .collection("menu")
        )
        # Find by SKU or doc ID
        matches = menu_ref.where("sku", "==", item_sku).stream()
        updated = False
        for doc in matches:
            doc.reference.update({
                "available":  available,
                "oos_at":     firestore.SERVER_TIMESTAMP if not available else None,
            })
            updated = True

        if not updated:
            # Try doc ID as fallback
            doc_snap = menu_ref.document(item_sku).get()
            if doc_snap.exists:
                doc_snap.reference.update({
                    "available": available,
                    "oos_at":    firestore.SERVER_TIMESTAMP if not available else None,
                })
                updated = True

        if not updated:
            # Try case-insensitive name match fallback
            target = item_sku.strip().lower()
            for doc in menu_ref.stream():
                if (doc.to_dict().get("name") or "").strip().lower() == target:
                    doc.reference.update({
                        "available": available,
                        "oos_at":    firestore.SERVER_TIMESTAMP if not available else None,
                    })
                    updated = True
    except Exception as e:
        print(f"[KDS] Mark menu OOS failed: {e}")
