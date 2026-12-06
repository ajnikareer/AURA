"""
POSAdapter — base interface every POS integration must implement.
Core app speaks only Canonical schema; adapters translate at the boundary.
"""
from abc import ABC, abstractmethod
from typing import Any


class POSAdapter(ABC):

    @abstractmethod
    async def push_order(self, canonical_order: dict) -> dict:
        """
        Translate canonical order → vendor payload and dispatch.
        Returns: { success, pos_order_id, raw_payload, adapter }
        """

    @abstractmethod
    async def sync_menu(self, hotel_id: str) -> list[dict]:
        """
        Fetch active items + availability from POS.
        Returns list of { sku, name, available, price }
        """

    @abstractmethod
    async def parse_webhook(self, raw_payload: dict) -> dict:
        """
        Normalize incoming vendor callbacks to canonical status event.
        Returns: { event_type, order_id, item_sku, status }
        event_type: ORDER_PREPARING | ORDER_READY | ITEM_OUT_OF_STOCK | ITEM_AVAILABLE
        """

    def adapter_name(self) -> str:
        return self.__class__.__name__
