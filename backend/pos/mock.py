"""
MockAdapter — sub-10ms local responder for hackathon demo.
Accepts the exact same canonical payload as production adapters.
Used when pos_provider == 'mock' or no POS is configured.
"""
import asyncio, uuid, time
from .base import POSAdapter


class MockAdapter(POSAdapter):

    async def push_order(self, canonical_order: dict) -> dict:
        await asyncio.sleep(0.008)   # simulate 8ms network
        pos_id = f"MOCK-{canonical_order.get('order_id','ORD')}-{uuid.uuid4().hex[:6].upper()}"
        # Build what a Petpooja-style payload would look like (for inspector)
        petpooja_payload = _to_petpooja(canonical_order)
        square_payload   = _to_square(canonical_order)
        return {
            "success":       True,
            "pos_order_id":  pos_id,
            "adapter":       "mock",
            "latency_ms":    8,
            "petpooja_payload": petpooja_payload,
            "square_payload":   square_payload,
        }

    async def sync_menu(self, hotel_id: str) -> list[dict]:
        return []   # mock: menu comes from Firestore

    async def parse_webhook(self, raw_payload: dict) -> dict:
        return {
            "event_type": raw_payload.get("event_type", "ORDER_READY"),
            "order_id":   raw_payload.get("order_id"),
            "item_sku":   raw_payload.get("item_sku"),
            "status":     raw_payload.get("status", "ready"),
        }


# ── Payload translators (used by inspector & real adapters) ──────────────────

def _to_petpooja(order: dict) -> dict:
    """Translate canonical order → Petpooja /save_order schema."""
    return {
        "app_key":    "{{PETPOOJA_APP_KEY}}",
        "app_secret": "{{PETPOOJA_APP_SECRET}}",
        "access_token": "{{PETPOOJA_ACCESS_TOKEN}}",
        "restID":     "{{PETPOOJA_REST_ID}}",
        "orderinfo": {
            "orderID":      order.get("order_id"),
            "orderType":    "1",           # 1 = Room Service
            "tableID":      order.get("room_id", ""),
            "tableName":    f"Room {order.get('room_id','')}",
            "customerName": f"Room {order.get('room_id','')} Guest",
            "paymentType":  "0",           # 0 = Room charge / post-paid
            "orderNote":    order.get("note", ""),
        },
        "items": [
            {
                "itemID":    item.get("sku", ""),
                "name":      item.get("name"),
                "quantity":  item.get("qty", 1),
                "variants":  [],
                "addons":    [],
                "note":      ", ".join(item.get("modifiers", [])),
            }
            for item in order.get("items", [])
        ],
    }


def _to_square(order: dict) -> dict:
    """Translate canonical order → Square /v2/orders schema."""
    import uuid as _uuid
    return {
        "idempotency_key": str(_uuid.uuid4()),
        "order": {
            "location_id": "{{SQUARE_LOCATION_ID}}",
            "reference_id": order.get("order_id"),
            "metadata": {
                "room_id":          order.get("room_id", ""),
                "hotel_id":         order.get("hotel_id", ""),
                "source":           "aura_voice_ai",
            },
            "line_items": [
                {
                    "name":              item.get("name"),
                    "quantity":          str(item.get("qty", 1)),
                    "catalog_object_id": item.get("sku", ""),
                    "note":              ", ".join(item.get("modifiers", [])),
                    "item_type":         "ITEM",
                }
                for item in order.get("items", [])
            ],
            "fulfillments": [
                {
                    "type": "DELIVERY",
                    "state": "PROPOSED",
                    "delivery_details": {
                        "recipient": {
                            "display_name": f"Room {order.get('room_id','')}",
                        },
                        "note": f"Room service — Room {order.get('room_id','')}",
                    },
                }
            ],
        },
    }
