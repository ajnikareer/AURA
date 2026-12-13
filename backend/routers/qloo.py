"""
Qloo Taste AI Router — Decoupled Cultural & Stay Curation for Guest PWA.
Runs completely outside the Gemini Live voice loop so <500ms voice latency is never impacted.

Endpoint:
  GET /api/guest/qloo-curate?hotel_id=demo-hotel&room=304&mood=foodie
"""
import os
import json
import re
from typing import Optional
import httpx
from fastapi import APIRouter
from firebase_admin import firestore
import google.generativeai as genai

router = APIRouter()
db = firestore.client()

QLOO_BASE_URL = os.getenv("QLOO_API_URL", "https://hackathon.api.qloo.com").rstrip("/")
QLOO_API_KEY  = os.getenv("QLOO_API_KEY", "hack_2e9a0b569f352f79299887692053d2cae44c293c")

genai.configure(api_key=os.getenv("GOOGLE_API_KEY"))
_flash = genai.GenerativeModel("gemini-3.5-flash-lite")

MOOD_QUERIES = {
    "foodie":   ["Paneer Tikka", "Vegetarian Fine Dining", "Rooftop Cafe"],
    "heritage": ["Heritage Palace Tour", "Art Gallery", "Cultural Walk"],
    "wellness": ["Ayurvedic Spa", "Yoga Retreat", "Herbal Tea"],
    "evening":  ["Live Acoustic Lounge", "Sunset Viewpoint", "Dessert Cafe"],
}


async def _fetch_qloo_entities(queries: list[str]) -> list[dict]:
    """Query Qloo /search with a strict 4.5s timeout so UI stays snappy."""
    entities = []
    if not QLOO_API_KEY:
        return entities
    headers = {"x-api-key": QLOO_API_KEY}
    async with httpx.AsyncClient(timeout=4.5) as client:
        for q in queries[:2]:
            try:
                resp = await client.get(
                    f"{QLOO_BASE_URL}/search",
                    headers=headers,
                    params={"query": q, "take": 3},
                )
                if resp.status_code == 200:
                    for item in resp.json().get("results", []):
                        name = item.get("name")
                        if name:
                            entities.append({
                                "name": name,
                                "entity_id": item.get("entity_id", ""),
                                "type": (item.get("types") or ["place"])[0].split(":")[-1],
                            })
            except Exception:
                continue
    return entities


def _load_guest_context(hotel_id: str, room_id: str) -> dict:
    hotel_ref = db.collection("hotels").document(hotel_id)
    h_doc = hotel_ref.get()
    h_data = h_doc.to_dict() if h_doc.exists else {}

    recent_items = []
    dietary_notes = []
    try:
        orders = list(hotel_ref.collection("orders").where("room_id", "==", str(room_id)).stream())
        for o in orders[:5]:
            od = o.to_dict() or {}
            for it in od.get("items", []):
                if it.get("name"):
                    recent_items.append(it["name"])
            dietary_notes.extend(od.get("dietary_flags", []))
    except Exception:
        pass

    hotel_services = [s.get("name") for s in (h_data.get("custom_services") or []) if s.get("name")]
    return {
        "hotel_name": h_data.get("hotel_name", "The Grand Lotus Resort"),
        "recent_items": list(dict.fromkeys(recent_items))[:4],
        "dietary_notes": list(dict.fromkeys(dietary_notes))[:4],
        "hotel_services": hotel_services[:6],
    }


def _fallback_curation(mood: str, ctx: dict, qloo_entities: list[dict]) -> dict:
    is_jain = any("jain" in d.lower() for d in ctx["dietary_notes"])
    diet_tag = "Jain & Veg Friendly" if is_jain else "Chef Curated"
    first_qloo = qloo_entities[0]["name"] if qloo_entities else "Jaipur Heritage Courtyard"
    return {
        "dining": [
            {"title": first_qloo, "subtitle": f"Matched to your {mood} taste · {diet_tag}", "tag": "Qloo Top Pick"},
            {"title": "Saffron Rooftop Terrace", "subtitle": "Artisanal North Indian & mocktails · 12 min drive", "tag": "94% Match"},
            {"title": "Courtyard Chai & Mithai Bar", "subtitle": "Cardamom tea, warm gulab jamun & acoustic sitar", "tag": "Evening Gem"},
        ],
        "itinerary": [
            {"time": "5:30 PM", "title": "Sunset Heritage Walk", "detail": "Guided cultural trail & photo spots near the palace wing"},
            {"time": "7:15 PM", "title": "Live Acoustic Courtyard", "detail": "Unwind with classical fusion & artisanal mocktails"},
            {"time": "8:30 PM", "title": "Signature Dinner Pairing", "detail": f"{diet_tag} tasting menu matched to your stay"},
        ],
        "hotel_pairings": [
            {"title": "Mango Lassi & Fresh Watermelon Juice", "subtitle": "Cool pairing for spiced starters · Order via Mira", "tag": "In-Room F&B"},
            {"title": "Ayurvedic Abhyanga Massage (60 min)", "subtitle": "Evening relaxation · Bookable by voice", "tag": "Spa & Wellness"},
            {"title": "Infinity Swimming Pool (Open till 10 PM)", "subtitle": "Heated rooftop pool with complimentary towels", "tag": "Resort Amenity"},
        ],
        "vibe": [
            {"title": "Midnight Monsoon & Acoustic Sitar", "subtitle": "Warm, mellow instrumental backdrop for your suite"},
            {"title": "Royal Rajasthan Heritage Stories", "subtitle": "Short curated audio guide for tomorrow's morning walk"},
        ],
    }


@router.get("/api/guest/qloo-curate")
async def qloo_curate(
    hotel_id: str = "demo-hotel",
    room: str = "304",
    mood: str = "foodie",
    token: Optional[str] = None,
):
    mood_key = mood.lower() if mood.lower() in MOOD_QUERIES else "foodie"
    ctx = _load_guest_context(hotel_id, room)

    queries = list(MOOD_QUERIES[mood_key])
    if ctx["recent_items"]:
        queries[0] = ctx["recent_items"][0]

    qloo_entities = await _fetch_qloo_entities(queries)
    curation = None

    try:
        prompt = (
            f"You are Qloo Taste AI integrated into AURA Hotel Concierge for {ctx['hotel_name']} (Room {room}).\n"
            f"Guest mood: {mood_key}.\n"
            f"Guest recent room orders: {ctx['recent_items'] or ['None yet']}.\n"
            f"Dietary preferences: {ctx['dietary_notes'] or ['Standard']}.\n"
            f"Available hotel amenities/services: {ctx['hotel_services'] or ['Pool, Spa, Yoga, Heritage Walk']}.\n"
            f"Live Qloo Taste AI entity signals: {json.dumps(qloo_entities[:4])}.\n\n"
            "Return ONLY valid JSON (no markdown) with this exact shape:\n"
            "{\n"
            '  "dining": [{"title": "...", "subtitle": "...", "tag": "..."}],\n'
            '  "itinerary": [{"time": "5:30 PM", "title": "...", "detail": "..."}],\n'
            '  "hotel_pairings": [{"title": "...", "subtitle": "...", "tag": "..."}],\n'
            '  "vibe": [{"title": "...", "subtitle": "..."}]\n'
            "}\n"
            "Keep 3 items in dining, 3 in itinerary, 3 in hotel_pairings (using the hotel's real services/drinks), and 2 in vibe. Be concise and culturally rich."
        )
        resp = _flash.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(temperature=0.35, max_output_tokens=700),
        )
        raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", resp.text.strip())
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and parsed.get("dining"):
            curation = parsed
    except Exception:
        curation = None

    if not curation:
        curation = _fallback_curation(mood_key, ctx, qloo_entities)

    return {
        "success": True,
        "mood": mood_key,
        "room": room,
        "hotel_name": ctx["hotel_name"],
        "based_on": ctx["recent_items"],
        "dietary_notes": ctx["dietary_notes"],
        "qloo_entities_count": len(qloo_entities),
        "qloo_entities": qloo_entities[:4],
        "source": "qloo_live" if qloo_entities else "qloo_fallback",
        "curation": curation,
    }
