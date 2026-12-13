"""
AURA Hospitality MCP Server
───────────────────────────
Model Context Protocol (MCP) server unifying all hotel guest & concierge
operations into one standard tool registry:
  - In-process dispatch (`dispatch_mcp_tool`) for zero-latency Gemini Live calls
  - Standard MCP JSON-RPC 2.0 endpoint (`POST /mcp`) + `GET /mcp/tools` manifest
    so any MCP client or inspector can discover and invoke all 12 tools.
"""

from typing import Any, Optional
from fastapi import APIRouter, Request
from mcp.server.fastmcp import FastMCP
from firebase_admin import firestore

mcp = FastMCP("aura-hospitality")
router = APIRouter()
db = firestore.client()

# Canonical MCP tool schemas (also exported to Gemini Live GUEST_TOOLS)
MCP_TOOL_DEFINITIONS = [
    {
        "name": "get_menu",
        "description": "Get hotel restaurant menu items. ALWAYS check availability before confirming an order.",
        "parameters": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "description": "Menu category: starters, mains, desserts, beverages, all",
                }
            },
        },
    },
    {
        "name": "place_order",
        "description": "Place a food or beverage order for the guest's room. Confirm items and total with guest BEFORE calling this. Include dietary requirements (Jain, vegan, no onion/garlic, gluten-free, halal, low spice) verbatim in special_instructions.",
        "parameters": {
            "type": "object",
            "required": ["items"],
            "properties": {
                "items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "item_id":  {"type": "string"},
                            "name":     {"type": "string"},
                            "quantity": {"type": "integer"},
                            "price":    {"type": "number"},
                            "modifiers": {
                                "type": "array",
                                "items": {"type": "string"},
                                "description": "Per-item prep notes e.g. ['extra butter', 'no onion']",
                            },
                        },
                    },
                },
                "special_instructions": {
                    "type": "string",
                    "description": "Full dietary/allergen notes for the whole order.",
                },
            },
        },
    },
    {
        "name": "get_my_status",
        "description": "Check live status and ETA of the current room's active food orders and service requests. Use whenever the guest asks 'where is my order?', 'what is the status?', etc.",
        "parameters": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "get_spa_availability",
        "description": "Get available spa treatment slots for a date.",
        "parameters": {
            "type": "object",
            "required": ["date"],
            "properties": {
                "date": {"type": "string", "description": "Date in YYYY-MM-DD format or 'today', 'tomorrow'"}
            },
        },
    },
    {
        "name": "book_spa",
        "description": "Book a spa treatment. Always call get_spa_availability first, then confirm the slot with the guest.",
        "parameters": {
            "type": "object",
            "required": ["treatment", "date", "time"],
            "properties": {
                "treatment": {"type": "string", "description": "e.g. Swedish Massage, Deep Tissue, Facial"},
                "date":      {"type": "string"},
                "time":      {"type": "string", "description": "e.g. 2:00 PM"},
            },
        },
    },
    {
        "name": "raise_housekeeping_ticket",
        "description": "Raise a housekeeping, maintenance, amenity, or complaint request on behalf of the guest.",
        "parameters": {
            "type": "object",
            "required": ["issue_type", "description"],
            "properties": {
                "issue_type": {
                    "type": "string",
                    "enum": ["housekeeping", "maintenance", "amenity_request", "complaint", "other"],
                },
                "description": {"type": "string"},
                "priority": {
                    "type": "string",
                    "enum": ["low", "medium", "high"],
                    "description": "Default to medium unless urgent",
                },
            },
        },
    },
    {
        "name": "book_concierge_service",
        "description": "Arrange concierge services: taxi/cab, airport transfer, laundry pickup, wake-up call, luggage assistance, or restaurant table reservation.",
        "parameters": {
            "type": "object",
            "required": ["service_type", "details"],
            "properties": {
                "service_type": {
                    "type": "string",
                    "enum": ["taxi_cab", "airport_transfer", "laundry", "wakeup_call", "luggage", "restaurant_booking", "other_concierge"],
                },
                "details": {"type": "string", "description": "Time, destination, count, or special notes"},
                "scheduled_time": {"type": "string", "description": "Optional requested time, e.g. '6:30 AM' or 'tomorrow 4 PM'"},
            },
        },
    },
    {
        "name": "set_dnd",
        "description": "Turn Do Not Disturb (DND) on or off for the guest's room.",
        "parameters": {
            "type": "object",
            "required": ["enabled"],
            "properties": {
                "enabled": {"type": "boolean", "description": "true to enable DND, false to disable DND"}
            },
        },
    },
    {
        "name": "get_hotel_info",
        "description": "Get hotel amenity info — pool hours, gym, restaurant timings, WiFi, parking, laundry, etc.",
        "parameters": {
            "type": "object",
            "properties": {
                "topic": {"type": "string", "description": "e.g. pool, gym, restaurant, checkout, wifi, parking"}
            },
        },
    },
    {
        "name": "request_checkout",
        "description": "Initiate express checkout or request a late checkout extension.",
        "parameters": {
            "type": "object",
            "properties": {
                "type":          {"type": "string", "enum": ["express", "late"]},
                "checkout_time": {"type": "string", "description": "Requested time for late checkout, e.g. '2:00 PM'"},
            },
        },
    },
    {
        "name": "emergency_escalate",
        "description": "ONLY use for genuine emergencies: medical, fire, security threat, serious injury, or immediate danger.",
        "parameters": {
            "type": "object",
            "required": ["emergency_type", "description"],
            "properties": {
                "emergency_type": {
                    "type": "string",
                    "enum": ["medical", "fire", "security", "injury", "other_emergency"],
                },
                "description": {"type": "string"},
            },
        },
    },
    {
        "name": "remember_guest_name",
        "description": "Call ONCE when the guest tells you their name, then greet them warmly by name.",
        "parameters": {
            "type": "object",
            "required": ["name"],
            "properties": {
                "name": {"type": "string", "description": "Guest's first name or full name"}
            },
        },
    },
    {
        "name": "get_bill_preview",
        "description": "Show the guest an itemized preview of all charges on their room bill so far: food orders, spa bookings, and any other services. Call when guest asks 'what's my bill?', 'how much have I spent?', 'show me my charges', or similar.",
        "parameters": {
            "type": "object",
            "properties": {},
        },
    },
]


# Register tools on FastMCP instance for standard MCP introspection
for _tool in MCP_TOOL_DEFINITIONS:
    _tname = _tool["name"]
    _tdesc = _tool["description"]

    def _make_mcp_fn(tool_name: str, tool_desc: str):
        async def _fn(hotel_id: str = "demo-hotel", room_id: str = "101", args: Optional[dict[str, Any]] = None) -> dict:
            from routers.guest_ws import execute_tool
            res = await execute_tool(tool_name, dict(args or {}), hotel_id, room_id, session_state={})
            res.pop("_widget", None)
            return res
        _fn.__name__ = tool_name
        _fn.__doc__ = tool_desc
        return _fn

    mcp.tool(name=_tname, description=_tdesc)(_make_mcp_fn(_tname, _tdesc))


@router.get("/mcp/tools")
async def list_mcp_tools():
    """Human- and inspector-friendly MCP tool catalog."""
    return {
        "server": "aura-hospitality",
        "protocol": "MCP 2024-11-05 / JSON-RPC 2.0",
        "tool_count": len(MCP_TOOL_DEFINITIONS),
        "tools": [
            {
                "name": t["name"],
                "description": t["description"],
                "inputSchema": t["parameters"],
            }
            for t in MCP_TOOL_DEFINITIONS
        ],
    }


@router.post("/mcp")
async def mcp_jsonrpc_endpoint(request: Request):
    """
    Standard stateless MCP JSON-RPC 2.0 endpoint supporting:
      - initialize
      - tools/list
      - tools/call
    """
    from routers.guest_ws import execute_tool

    payload = await request.json()
    rpc_id  = payload.get("id")
    method  = payload.get("method")
    params  = payload.get("params") or {}

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": rpc_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "serverInfo": {"name": "aura-hospitality", "version": "1.0.0"},
                "capabilities": {"tools": {}},
            },
        }

    if method == "tools/list":
        return {
            "jsonrpc": "2.0",
            "id": rpc_id,
            "result": {
                "tools": [
                    {
                        "name": t["name"],
                        "description": t["description"],
                        "inputSchema": t["parameters"],
                    }
                    for t in MCP_TOOL_DEFINITIONS
                ]
            },
        }

    if method == "tools/call":
        tool_name = params.get("name", "")
        raw_args  = dict(params.get("arguments") or {})
        hotel_id  = raw_args.pop("hotel_id", "demo-hotel")
        room_id   = raw_args.pop("room_id", "101")
        result    = await execute_tool(tool_name, raw_args, hotel_id, room_id, session_state={})
        result.pop("_widget", None)
        import json as _json
        return {
            "jsonrpc": "2.0",
            "id": rpc_id,
            "result": {
                "content": [{"type": "text", "text": _json.dumps(result)}],
            },
        }

    return {
        "jsonrpc": "2.0",
        "id": rpc_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }
