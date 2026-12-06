"""
SimphonyAdapter — Oracle Micros Simphony (5-star hotel standard).
Production access via Oracle Hospitality Integration Platform (OHIP).
Apply at: oracle.com/industries/hospitality/integration-platform
"""
import httpx
from .base import POSAdapter


class SimphonyAdapter(POSAdapter):

    def __init__(self, base_url: str, client_id: str, client_secret: str,
                 property_code: str, revenue_center_id: int = 1):
        self.base_url           = base_url.rstrip("/")
        self.client_id          = client_id
        self.client_secret      = client_secret
        self.property_code      = property_code
        self.revenue_center_id  = revenue_center_id
        self._token             = None

    async def _get_token(self) -> str:
        if self._token:
            return self._token
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{self.base_url}/oauth/v1/token",
                data={"grant_type": "client_credentials",
                      "client_id": self.client_id,
                      "client_secret": self.client_secret}
            )
            self._token = resp.json().get("access_token")
        return self._token

    async def push_order(self, canonical_order: dict) -> dict:
        token = await self._get_token()
        payload = {
            "checkDetails": {
                "revenueCenterId":  self.revenue_center_id,
                "table":            f"ROOM{canonical_order.get('room_id','')}",
                "employeeId":       "AURA_SYSTEM",
                "checkType":        "ROOM_SERVICE",
                "referenceId":      canonical_order.get("order_id"),
                "menuItems": [
                    {
                        "menuItemId":   int(item.get("sku", 0)) if str(item.get("sku","")).isdigit() else 0,
                        "menuItemName": item.get("name"),
                        "quantity":     item.get("qty", 1),
                        "specialInstructions": ", ".join(item.get("modifiers", [])),
                    }
                    for item in canonical_order.get("items", [])
                ],
            }
        }
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{self.base_url}/api/v1/{self.property_code}/checks",
                json=payload,
                headers={"Authorization": f"Bearer {token}"}
            )
            data = resp.json()

        return {
            "success":      resp.status_code in (200, 201),
            "pos_order_id": data.get("checkId", ""),
            "adapter":      "simphony",
            "raw_response": data,
        }

    async def sync_menu(self, hotel_id: str) -> list[dict]:
        # Production: GET /api/v1/{property}/menuItems
        return []

    async def parse_webhook(self, raw_payload: dict) -> dict:
        return {
            "event_type": "ORDER_READY",
            "order_id":   raw_payload.get("referenceId"),
            "item_sku":   None,
            "status":     raw_payload.get("checkStatus"),
        }
