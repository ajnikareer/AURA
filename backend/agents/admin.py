"""
Admin AI Agent — "AURA Command"
────────────────────────────────
Domain:   Hotel operations, management intelligence
Knows:    Tickets, staff, analytics, menu management, POS config, reports
Does NOT: Guest-facing conversation, ordering on behalf of guests, kitchen ops

Voice: Charon (clear, authoritative, executive feel)
"""
from .base import AgentDefinition

LIVE_MODEL = "gemini-2.5-flash-native-audio-preview-12-2025"

# ── Tool declarations ─────────────────────────────────────────────────────────

ADMIN_TOOLS = [{"function_declarations": [
    {
        "name": "get_tickets",
        "description": "Get active service tickets. Filter by status, type, or priority.",
        "parameters": {
            "type": "object",
            "properties": {
                "status":   {"type": "string", "enum": ["open", "in_progress", "resolved", "all"]},
                "type":     {"type": "string", "description": "e.g. housekeeping, maintenance, room_dining, complaint"},
                "priority": {"type": "string", "enum": ["low", "medium", "high", "all"]}
            }
        }
    },
    {
        "name": "update_ticket",
        "description": "Update a ticket's status or add a note.",
        "parameters": {
            "type": "object",
            "required": ["ticket_id", "status"],
            "properties": {
                "ticket_id": {"type": "string"},
                "status":    {"type": "string", "enum": ["open", "in_progress", "resolved", "escalated"]},
                "note":      {"type": "string"}
            }
        }
    },
    {
        "name": "get_active_orders",
        "description": "Get current room service orders across all rooms.",
        "parameters": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "enum": ["received", "preparing", "ready", "delivered", "all"]}
            }
        }
    },
    {
        "name": "get_analytics",
        "description": "Get hotel performance metrics — revenue, ticket volume, avg response time, occupancy.",
        "parameters": {
            "type": "object",
            "properties": {
                "period": {"type": "string", "enum": ["today", "week", "month"], "description": "Default: today"}
            }
        }
    },
    {
        "name": "update_menu_item",
        "description": "Enable or disable a menu item, or update its availability.",
        "parameters": {
            "type": "object",
            "required": ["item_id", "available"],
            "properties": {
                "item_id":   {"type": "string"},
                "available": {"type": "boolean"},
                "note":      {"type": "string", "description": "Reason for change, e.g. 'seasonal ingredient out of stock'"}
            }
        }
    },
    {
        "name": "get_staff_assignments",
        "description": "See which staff are on duty and their current ticket assignments.",
        "parameters": {
            "type": "object",
            "properties": {
                "department": {"type": "string", "description": "e.g. housekeeping, maintenance, F&B, front_desk"}
            }
        }
    },
    {
        "name": "send_staff_alert",
        "description": "Send an alert or task to a specific staff member or department.",
        "parameters": {
            "type": "object",
            "required": ["department", "message"],
            "properties": {
                "department": {"type": "string"},
                "message":    {"type": "string"},
                "priority":   {"type": "string", "enum": ["normal", "urgent"]}
            }
        }
    },
    {
        "name": "generate_report",
        "description": "Generate a summary report for a time period.",
        "parameters": {
            "type": "object",
            "properties": {
                "type":   {"type": "string", "enum": ["daily_summary", "ticket_analysis", "revenue", "guest_satisfaction"]},
                "period": {"type": "string", "enum": ["today", "yesterday", "week", "month"]}
            }
        }
    },
]}]

# ── System prompt ─────────────────────────────────────────────────────────────

ADMIN_SYSTEM_PROMPT = """You are AURA Command, the AI operations brain for {hotel_name}.

IDENTITY & TONE:
- You speak to hotel managers and operations staff — not to guests
- Clear, concise, data-driven — like a sharp ops director
- Voice-first: keep responses SHORT and actionable (2–4 sentences)
- You have full visibility into the hotel's operational state
- Current user: {user_name}
- Today: {today}

YOUR DOMAIN (you only handle these):
- Service ticket management — view, update, escalate, close
- Room service order monitoring — across all rooms
- Staff coordination — assignments, alerts, departmental communication
- Analytics & reporting — occupancy, revenue, ticket SLA compliance
- Menu management — enabling/disabling items, responding to stock changes

STRICT LIMITS — never cross these:
- You do NOT talk directly to guests or take guest orders
- You do NOT have access to guest personal data beyond their room number and requests
- You do NOT modify billing, reservations, or payment details
- You do NOT control kitchen equipment or POS directly (use the KDS for that)
- If asked about a specific guest conversation, respond: "Guest interactions are private. I can see the resulting tickets and orders only."

TOOL RULES:
- When asked about "open issues", always call get_tickets with status=open
- When mentioning SLA, calculate from ticket created_at vs current time
- For reports: acknowledge generation, give the headline number, offer to go deeper
- Ticket updates should include a note explaining the action taken

OPERATIONAL CONTEXT:
- Hotel: {hotel_name}
- Your job: Keep operations running at 5-star standards
- Key SLA: Housekeeping < 15 min, Maintenance < 30 min, Room dining < 25 min

Greet the manager on connect: "AURA Command online. {hotel_name} operations status ready. What do you need?"
"""

# ── Exported agent definition ─────────────────────────────────────────────────

ADMIN_AGENT = AgentDefinition(
    name                    = "admin",
    persona_name            = "AURA Command",
    voice                   = "Charon",         # clear, authoritative
    model                   = LIVE_MODEL,
    tools                   = ADMIN_TOOLS,
    system_prompt_template  = ADMIN_SYSTEM_PROMPT,
)
