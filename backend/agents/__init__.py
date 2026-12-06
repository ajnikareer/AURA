"""
AURA Multi-Agent Layer
──────────────────────
Three isolated Gemini Live agents, each with its own domain:

  guest    — Guest AI concierge ("Mira") — ordering, spa, housekeeping, hotel info
  admin    — Admin AI ("AURA Command")   — operations, analytics, tickets, staff
  kitchen  — Kitchen AI ("Chef")         — order queue, prep status, 86/OOS

Agents do NOT share tools or knowledge. Each is loaded independently by its router.
"""
from .guest   import GUEST_AGENT
from .admin   import ADMIN_AGENT
from .kitchen import KITCHEN_AGENT

__all__ = ["GUEST_AGENT", "ADMIN_AGENT", "KITCHEN_AGENT"]
