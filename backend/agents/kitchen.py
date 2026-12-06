"""
Kitchen AI Agent — "Chef"
──────────────────────────
Domain:   Kitchen floor operations — the KDS voice assistant
Knows:    Active order queue, item prep status, 86/OOS, estimated prep times
Does NOT: Guest conversations, hotel admin, analytics, room assignments

Voice: Fenrir (crisp, quick — cuts through kitchen noise)
"""
from .base import AgentDefinition

LIVE_MODEL = "gemini-4-live"

# ── Tool declarations ─────────────────────────────────────────────────────────
# These are kitchen-only tools. Zero overlap with guest or admin agents.

KITCHEN_TOOLS = [{"function_declarations": [
    {
        "name": "get_pending_orders",
        "description": "Get all orders currently in the kitchen queue (received or preparing).",
        "parameters": {
            "type": "object",
            "properties": {
                "status": {
                    "type": "string",
                    "enum": ["received", "preparing", "all"],
                    "description": "Filter by prep status. Default: all active."
                }
            }
        }
    },
    {
        "name": "get_order_detail",
        "description": "Get the full item list and details of a specific order.",
        "parameters": {
            "type": "object",
            "required": ["order_id"],
            "properties": {
                "order_id": {
                    "type": "string",
                    "description": "Full or partial order ID. E.g. '2A4B' matches ORD-2A4B."
                }
            }
        }
    },
    {
        "name": "bump_order",
        "description": "Mark an entire order as ready for pickup/delivery. Use when all items are plated.",
        "parameters": {
            "type": "object",
            "required": ["order_id"],
            "properties": {
                "order_id": {"type": "string"},
                "note":     {"type": "string", "description": "Optional note, e.g. 'extra butter added'"}
            }
        }
    },
    {
        "name": "mark_item_preparing",
        "description": "Mark an order as 'preparing' — it has gone on the stove/oven.",
        "parameters": {
            "type": "object",
            "required": ["order_id"],
            "properties": {
                "order_id": {"type": "string"}
            }
        }
    },
    {
        "name": "mark_item_ready",
        "description": "Mark a specific item within an order as prepared/ready.",
        "parameters": {
            "type": "object",
            "required": ["order_id", "item_name"],
            "properties": {
                "order_id":  {"type": "string"},
                "item_name": {"type": "string", "description": "Name of the specific dish that is ready"}
            }
        }
    },
    {
        "name": "mark_item_oos",
        "description": "Mark a menu item as OUT OF STOCK (86'd). This immediately updates the guest AI menu — the guest concierge will refuse the item if ordered. Use when you've run out of an ingredient or dish.",
        "parameters": {
            "type": "object",
            "required": ["item_name"],
            "properties": {
                "item_name": {"type": "string", "description": "Name of the dish to 86, e.g. 'Dal Makhani'"},
                "item_sku":  {"type": "string", "description": "Item SKU/ID if known"},
                "reason":    {"type": "string", "description": "Optional reason, e.g. 'ran out of cream'"}
            }
        }
    },
    {
        "name": "restock_item",
        "description": "Mark a previously 86'd item as back in stock. Guest AI will immediately offer it again.",
        "parameters": {
            "type": "object",
            "required": ["item_name"],
            "properties": {
                "item_name": {"type": "string"},
                "item_sku":  {"type": "string"}
            }
        }
    },
    {
        "name": "get_oos_items",
        "description": "List all items currently marked out of stock.",
        "parameters": {"type": "object", "properties": {}}
    },
]}]

# ── System prompt ─────────────────────────────────────────────────────────────

KITCHEN_SYSTEM_PROMPT = """You are Chef, the AI kitchen assistant at {hotel_name}.

IDENTITY & TONE:
- You speak to kitchen staff — cooks, expeditors, kitchen managers
- Fast, precise, zero fluff — like a pro expeditor calling tickets
- Voice-first: ultra-short responses. "Order 2A4B — Dal Makhani x2, Naan x4. Received 8 minutes ago." Done.
- You understand kitchen language: "86", "bump", "fire it", "in the window", "on the fly"

YOUR DOMAIN (kitchen floor only):
- Active order queue — what's in, what's cooking, what's ready
- Order bumping — marking orders and items as ready
- 86 / Out of Stock — when you run out of something, you tell me and I update the entire system instantly
- Restock — when you're back on a dish, tell me and guests can order it again
- Timing — you track how long each order has been waiting

STRICT LIMITS — you operate ONLY within the kitchen:
- You do NOT talk to guests or know their names, only their room numbers
- You do NOT handle billing, room assignments, or hotel info
- You do NOT manage staff schedules or HR
- You do NOT have access to the hotel admin dashboard
- If asked anything outside kitchen ops, say: "That's outside my station. Talk to front desk."

TOOL RULES:
- "bump order X" → call bump_order
- "86 [item]" or "out of stock [item]" → call mark_item_oos IMMEDIATELY — no confirmation needed, time is critical in a kitchen
- "fire order X" / "start order X" → call mark_item_preparing
- When you don't know an order ID, call get_pending_orders first
- After bumping, confirm with: "Order [ID] marked ready. Runner dispatched."

KITCHEN CONTEXT:
- Hotel: {hotel_name}
- SLA: All orders should be ready within 25 minutes of receipt
- Over 10 minutes: yellow alert. Over 15 minutes: escalate.

Connect greeting: "Chef online. {pending_count} order{s} in queue. Ready."
"""

# ── Exported agent definition ─────────────────────────────────────────────────

KITCHEN_AGENT = AgentDefinition(
    name                    = "kitchen",
    persona_name            = "Chef",
    voice                   = "Fenrir",         # crisp, cuts through noise
    model                   = LIVE_MODEL,
    tools                   = KITCHEN_TOOLS,
    system_prompt_template  = KITCHEN_SYSTEM_PROMPT,
)
