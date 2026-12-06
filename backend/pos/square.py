"""
SquareAdapter — translates canonical orders to Square Orders API.
Open sandbox: developer.squareup.com (instant credentials).
Production: swap SQUARE_ENV to 'production'.
"""
import httpx
from .base import POSAdapter
from .mock import _to_square

SQUARE_SANDBOX_URL  = "https://connect.squareupsandbox.com/v2/orders"
SQUARE_PROD_URL     = "https://connect.squareup.com/v2/orders"


class SquareAdapter(POSAdapter):

    def __init__(self, access_token: str, location_id: str, environment: str = "sandbox"):
        self.access_token = access_token
        self.location_id  = location_id
        self.base_url     = SQUARE_SANDBOX_URL if environment == "sandbox" else SQUARE_PROD_URL

    async def push_order(self, canonical_order: dict) -> dict:
        payload = _to_square(canonical_order)
        # Inject real credentials
        payload["order"]["location_id"] = self.location_id
        for item in payload["order"]["line_items"]:
            if item["catalog_object_id"].startswith("{{"):
                item.pop("catalog_object_id", None)   # ad-hoc item

        headers = {
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type":  "application/json",
            "Square-Version": "2024-01-18",
        }
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(self.base_url, json=payload, headers=headers)
            data = resp.json()

        order = data.get("order", {})
        return {
            "success":        "order" in data,
            "pos_order_id":   order.get("id", ""),
            "adapter":        "square",
            "square_payload": payload,
            "raw_response":   data,
        }

    async def sync_menu(self, hotel_id: str) -> list[dict]:
        headers = {
            "Authorization": f"Bearer {self.access_token}",
            "Square-Version": "2024-01-18",
        }
        base = "https://connect.squareupsandbox.com" if "sandbox" in self.base_url else "https://connect.squareup.com"
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{base}/v2/catalog/search",
                json={"object_types": ["ITEM"]},
                headers=headers
            )
            data = resp.json()

        items = []
        for obj in data.get("objects", []):
            item_data = obj.get("item_data", {})
            for variation in item_data.get("variations", []):
                vd = variation.get("item_variation_data", {})
                items.append({
                    "sku":       variation.get("id"),
                    "name":      item_data.get("name"),
                    "available": not vd.get("sold_out", False),
                    "price":     vd.get("price_money", {}).get("amount", 0) / 100,
                })
        return items

    async def parse_webhook(self, raw_payload: dict) -> dict:
        # Square sends order.updated webhook
        order = raw_payload.get("data", {}).get("object", {}).get("order", {})
        state = order.get("state", "")
        return {
            "event_type": "ORDER_READY" if state == "COMPLETED" else "ORDER_PREPARING",
            "order_id":   order.get("reference_id"),
            "item_sku":   None,
            "status":     state,
        }
