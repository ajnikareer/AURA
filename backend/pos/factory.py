"""
POS Adapter Factory
-------------------
get_pos_adapter(hotel_config) → POSAdapter instance.

hotel_config is typically loaded from Firestore: hotels/{id}.pos_config

{
  "provider": "mock" | "petpooja" | "square" | "simphony" | "posist",
  ...provider-specific credential keys...
}
"""
from .base       import POSAdapter
from .mock       import MockAdapter
from .petpooja   import PetpoojaAdapter
from .square     import SquareAdapter
from .simphony   import SimphonyAdapter
from .posist     import PosistAdapter


def get_pos_adapter(hotel_config: dict | None) -> POSAdapter:
    """
    Returns the right adapter for the hotel's configured POS provider.
    Falls back to MockAdapter if no config is present — safe for hackathon demo.
    """
    if not hotel_config:
        return MockAdapter()

    provider = (hotel_config.get("provider") or "mock").lower()

    if provider == "petpooja":
        return PetpoojaAdapter(
            app_key      = hotel_config.get("app_key") or "",
            app_secret   = hotel_config.get("app_secret") or "",
            access_token = hotel_config.get("access_token") or "",
            rest_id      = hotel_config.get("rest_id") or "",
        )

    if provider == "square":
        return SquareAdapter(
            access_token = hotel_config.get("access_token") or "",
            location_id  = hotel_config.get("location_id") or "",
            environment  = hotel_config.get("environment") or "sandbox",
        )

    if provider == "simphony":
        return SimphonyAdapter(
            base_url            = hotel_config.get("base_url") or "",
            client_id           = hotel_config.get("client_id") or "",
            client_secret       = hotel_config.get("client_secret") or "",
            property_code       = hotel_config.get("property_code") or "",
            revenue_center_id   = int(hotel_config.get("revenue_center_id") or 1),
        )

    if provider == "posist":
        return PosistAdapter(
            api_key       = hotel_config.get("api_key") or "",
            restaurant_id = hotel_config.get("restaurant_id") or "",
            base_url      = hotel_config.get("base_url") or "https://api.posist.com",
        )

    # Default / "mock"
    return MockAdapter()
