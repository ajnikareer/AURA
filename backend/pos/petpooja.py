"""
PetpoojaAdapter — translates canonical orders to Petpooja /save_order schema.
Dominant POS in India (1L+ restaurants). Requires partner credentials.
Contact: support@petpooja.com for staging access.
"""
import httpx
from .base import POSAdapter
from .mock import _to_petpooja


PETPOOJA_API_URL = "https://www.petpooja.com/APIv3/save_order"


class PetpoojaAdapter(POSAdapter):

    def __init__(self, app_key: str, app_secret: str, access_token: str, rest_id: str):
        self.app_key      = app_key
        self.app_secret   = app_secret
        self.access_token = access_token
        self.rest_id      = rest_id

    async def push_order(self, canonical_order: dict) -> dict:
        payload = _to_petpooja(canonical_order)
        payload["app_key"]      = self.app_key
        payload["app_secret"]   = self.app_secret
        payload["access_token"] = self.access_token
        payload["restID"]       = self.rest_id

        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(PETPOOJA_API_URL, json=payload)
            data = resp.json()

        return {
            "success":          data.get("status") == "1",
            "pos_order_id":     data.get("orderID", ""),
            "adapter":          "petpooja",
            "petpooja_payload": payload,
            "raw_response":     data,
        }

    async def sync_menu(self, hotel_id: str) -> list[dict]:
        # POST /APIv3/item_list with credentials
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                "https://www.petpooja.com/APIv3/item_list",
                json={
                    "app_key":      self.app_key,
                    "app_secret":   self.app_secret,
                    "access_token": self.access_token,
                    "restID":       self.rest_id,
                }
            )
            data = resp.json()

        items = []
        for item in data.get("itemslist", []):
            items.append({
                "sku":       str(item.get("itemid")),
                "name":      item.get("itemname"),
                "available": item.get("active") == "1",
                "price":     float(item.get("price", 0)),
            })
        return items

    async def parse_webhook(self, raw_payload: dict) -> dict:
        # Petpooja sends: { type: "item_status", itemid: "101", status: "0/1" }
        event_map = {
            "item_status":    "ITEM_OUT_OF_STOCK" if raw_payload.get("status") == "0" else "ITEM_AVAILABLE",
            "order_status":   "ORDER_READY" if raw_payload.get("orderstatus") == "ready" else "ORDER_PREPARING",
        }
        return {
            "event_type": event_map.get(raw_payload.get("type", ""), "UNKNOWN"),
            "order_id":   raw_payload.get("orderID"),
            "item_sku":   str(raw_payload.get("itemid", "")),
            "status":     raw_payload.get("status"),
        }
