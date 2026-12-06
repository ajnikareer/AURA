"""
PosistAdapter — Posist (now Restroworks) POS.
Used by Burger King India, Pizza Hut India, Starbucks India, Nando's.
API: developer.posist.com (partner program required)
"""
import httpx
from .base import POSAdapter


class PosistAdapter(POSAdapter):

    def __init__(self, api_key: str, restaurant_id: str, base_url: str = "https://api.posist.com"):
        self.api_key        = api_key
        self.restaurant_id  = restaurant_id
        self.base_url       = base_url

    async def push_order(self, canonical_order: dict) -> dict:
        payload = {
            "restaurant_id": self.restaurant_id,
            "external_order_id": canonical_order.get("order_id"),
            "order_type": "ROOM_SERVICE",
            "table_identifier": f"Room {canonical_order.get('room_id','')}",
            "items": [
                {
                    "item_id":    item.get("sku"),
                    "item_name":  item.get("name"),
                    "quantity":   item.get("qty", 1),
                    "customizations": [
                        {"name": mod} for mod in item.get("modifiers", [])
                    ],
                }
                for item in canonical_order.get("items", [])
            ],
        }
        headers = {"X-Posist-API-Key": self.api_key, "Content-Type": "application/json"}

        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{self.base_url}/v2/orders",
                json=payload, headers=headers
            )
            data = resp.json()

        return {
            "success":      data.get("success", False),
            "pos_order_id": data.get("order_id", ""),
            "adapter":      "posist",
            "raw_response": data,
        }

    async def sync_menu(self, hotel_id: str) -> list[dict]:
        return []

    async def parse_webhook(self, raw_payload: dict) -> dict:
        return {
            "event_type": "ORDER_READY",
            "order_id":   raw_payload.get("external_order_id"),
            "item_sku":   None,
            "status":     raw_payload.get("status"),
        }
