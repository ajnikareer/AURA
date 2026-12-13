"""
Staff Management
────────────────
POST /api/admin/staff
  → Verifies admin Bearer token (Firebase ID token with role=admin|owner)
  → Creates Firebase Auth user: email={mobile}@{hotel_id}.aura, password=auto-generated
  → Writes Firestore doc to hotels/{hotel_id}/staff/{uid}
  → Returns credentials for the admin to share

DELETE /api/admin/staff/{staff_id}
  → Deletes Firebase Auth user + Firestore doc
"""

import random
import string
from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel
from firebase_admin import auth as fb_auth, firestore

router = APIRouter()
db     = firestore.client()


# ── helpers ────────────────────────────────────────────────────────────────

def _gen_password() -> str:
    """Generate a shareable password like 'Aura@7342'"""
    digits = random.randint(1000, 9999)
    return f"Aura@{digits}"


def _verify_admin_token(authorization: str | None, hotel_id: str) -> dict:
    """
    Decode the Firebase ID token from the Authorization header.
    Returns the decoded token claims or raises 401/403.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing or invalid Authorization header")
    id_token = authorization.split(" ", 1)[1]
    try:
        claims = fb_auth.verify_id_token(id_token)
    except Exception as e:
        raise HTTPException(401, f"Invalid token: {e}")

    if claims.get("hotel_id") != hotel_id:
        raise HTTPException(403, "Token hotel_id does not match request hotel_id")
    if claims.get("role") not in ("admin", "owner"):
        raise HTTPException(403, "Only admins and owners can manage staff")

    return claims


# ── request / response models ───────────────────────────────────────────────

class AddStaffRequest(BaseModel):
    hotel_id:   str
    name:       str
    mobile:     str          # digits only, e.g. "9876543210"
    department: str
    role:       str          # "staff" | "supervisor" | "manager"


class StaffCredentials(BaseModel):
    staff_id:      str
    name:          str
    mobile:        str
    auth_email:    str
    auth_password: str
    department:    str
    role:          str


class DeleteStaffRequest(BaseModel):
    hotel_id: str


# ── routes ──────────────────────────────────────────────────────────────────

@router.post("/staff", response_model=StaffCredentials)
async def add_staff(body: AddStaffRequest, authorization: str | None = Header(default=None)):
    """
    Creates a Firebase Auth user + Firestore staff record.
    Called from Admin Web with the logged-in admin's ID token as Bearer.
    """
    _verify_admin_token(authorization, body.hotel_id)

    mobile  = body.mobile.strip()
    if not mobile.isdigit() or not (7 <= len(mobile) <= 15):
        raise HTTPException(400, "mobile must be 7–15 digits")

    auth_email    = f"{mobile}@{body.hotel_id}.aura"
    auth_password = _gen_password()

    # Create Firebase Auth user
    try:
        user_record = fb_auth.create_user(
            email=auth_email,
            password=auth_password,
            display_name=body.name,
        )
    except fb_auth.EmailAlreadyExistsError:
        # Staff already has an auth account — reuse UID, regenerate password
        user_record = fb_auth.get_user_by_email(auth_email)
        fb_auth.update_user(user_record.uid, password=auth_password)

    uid = user_record.uid

    # Set custom claims so Firestore rules can verify hotel_id + role
    fb_auth.set_custom_user_claims(uid, {
        "hotel_id": body.hotel_id,
        "role":     body.role,
    })

    # Write Firestore staff doc (keyed by Firebase Auth UID)
    staff_ref = (
        db.collection("hotels")
          .document(body.hotel_id)
          .collection("staff")
          .document(uid)
    )
    staff_ref.set({
        "name":          body.name,
        "mobile":        mobile,
        "auth_email":    auth_email,
        "auth_password": auth_password,   # stored so admin can share creds
        "department":    body.department,
        "role":          body.role,
        "status":        "off-duty",
        "uid":           uid,
        "created_at":    firestore.SERVER_TIMESTAMP,
    })

    return StaffCredentials(
        staff_id=uid,
        name=body.name,
        mobile=mobile,
        auth_email=auth_email,
        auth_password=auth_password,
        department=body.department,
        role=body.role,
    )


@router.delete("/staff/{staff_id}")
async def remove_staff(
    staff_id: str,
    body: DeleteStaffRequest,
    authorization: str | None = Header(default=None),
):
    """
    Deletes Firebase Auth user + Firestore staff doc.
    """
    _verify_admin_token(authorization, body.hotel_id)

    # Delete Firebase Auth user (best-effort — may already be deleted)
    try:
        fb_auth.delete_user(staff_id)
    except fb_auth.UserNotFoundError:
        pass

    # Delete Firestore doc
    (
        db.collection("hotels")
          .document(body.hotel_id)
          .collection("staff")
          .document(staff_id)
          .delete()
    )

    return {"deleted": staff_id}


# ── Shift Handover Brief ───────────────────────────────────────────────────

import os, json
from datetime import datetime, timedelta
import google.generativeai as genai

genai.configure(api_key=os.getenv('GOOGLE_API_KEY'))
_flash = genai.GenerativeModel('gemini-3.5-flash-lite')


@router.post('/handover-brief')
async def handover_brief(hotel_id: str = 'demo-hotel', authorization: str = Header(None)):
    """Generate an AI shift handover brief for the outgoing shift."""
    # Fetch last 8 hours of tickets
    cutoff = datetime.utcnow() - timedelta(hours=8)
    tickets_ref = db.collection('hotels').document(hotel_id).collection('tickets')
    all_tickets = [t.to_dict() for t in tickets_ref.stream()]

    open_tickets     = [t for t in all_tickets if t.get('status') in ('open', 'in_progress')]
    resolved_tickets = [t for t in all_tickets if t.get('status') in ('resolved', 'closed', 'done')]

    # Fetch active orders
    orders_ref = db.collection('hotels').document(hotel_id).collection('orders')
    active_orders = [o.to_dict() for o in orders_ref.where('status', 'in', ['received', 'preparing']).stream()]

    # Identify watch-list rooms (rooms with 2+ open tickets)
    room_counts = {}
    for t in open_tickets:
        r = str(t.get('room_number', ''))
        if r:
            room_counts[r] = room_counts.get(r, 0) + 1
    watch_rooms = [r for r, c in room_counts.items() if c >= 2]

    # Build context for Gemini
    context = {
        'timestamp': datetime.utcnow().strftime('%H:%M UTC'),
        'open_tickets': [{'room': t.get('room_number'), 'type': t.get('issue_type'), 'priority': t.get('priority'), 'desc': t.get('description', '')[:80]} for t in open_tickets[:15]],
        'resolved_this_shift': len(resolved_tickets),
        'active_orders': len(active_orders),
        'watch_rooms': watch_rooms,
    }

    prompt = f"""You are the AURA hotel AI. Generate a concise shift handover brief for the INCOMING shift supervisor.

Current data:
{json.dumps(context, indent=2)}

Write a professional, scannable brief with these sections:
1. SHIFT SUMMARY (2 sentences)
2. URGENT ITEMS (bullet list of open high-priority items, if any)
3. PENDING WORK ({len(open_tickets)} open, {len(active_orders)} active orders)
4. WATCH LIST (rooms needing attention)
5. HANDOVER NOTE (one closing sentence)

Keep it under 200 words. Be direct — this is for a busy hotel team."""

    try:
        resp = _flash.generate_content(prompt, generation_config=genai.types.GenerationConfig(temperature=0.3, max_output_tokens=512))
        brief_text = resp.text.strip()
    except Exception as e:
        brief_text = f'Handover brief unavailable: {e}'

    return {
        'success': True,
        'generated_at': datetime.utcnow().isoformat(),
        'brief': brief_text,
        'stats': {
            'open_tickets':    len(open_tickets),
            'resolved':        len(resolved_tickets),
            'active_orders':   len(active_orders),
            'watch_rooms':     watch_rooms,
        }
    }


# ── Preventive Maintenance Detection ─────────────────────────────────────────

MAINTENANCE_KEYWORDS = [
    'ac', 'air condition', 'air-condition', 'heater', 'heating',
    'plumbing', 'leak', 'leaking', 'pipe', 'tap', 'faucet',
    'electrical', 'electricity', 'socket', 'plug', 'light', 'bulb',
    'tv', 'television', 'remote', 'wifi', 'internet', 'elevator', 'lift',
    'door', 'lock', 'window', 'blind', 'curtain', 'shower', 'bath',
    'hot water', 'cold water', 'drainage', 'drain', 'smell', 'noise',
]

PRIORITY_KW = ['urgent', 'emergency', 'immediately', 'asap', 'broken', 'not working',
               'doesn\'t work', 'wont work', 'stopped working', 'flooding', 'gas leak']


@router.get('/maintenance-alerts')
async def maintenance_alerts(hotel_id: str = 'demo-hotel'):
    """
    Scan recent maintenance tickets and return AI-generated preventive alerts.
    Groups repeated issues by room/type to surface patterns.
    Returns alerts with severity (high/medium/low) and recommended action.
    """
    tickets_ref = db.collection('hotels').document(hotel_id).collection('tickets')
    all_tickets = [{'id': d.id, **d.to_dict()} for d in tickets_ref.stream()]

    # Filter to maintenance-related tickets
    maint_tickets = []
    for t in all_tickets:
        issue = (t.get('issue_type') or '').lower()
        dept  = (t.get('department') or '').lower()
        desc  = (t.get('description') or '').lower()

        is_maint = (
            issue == 'maintenance' or
            dept  == 'maintenance' or
            any(kw in desc for kw in MAINTENANCE_KEYWORDS)
        )
        if is_maint:
            maint_tickets.append(t)

    # Group by issue pattern and room
    from collections import defaultdict
    issue_counts: dict[str, int] = defaultdict(int)
    room_issues:  dict[str, list] = defaultdict(list)

    for t in maint_tickets:
        desc = (t.get('description') or '').lower()
        matched_kw = next((kw for kw in MAINTENANCE_KEYWORDS if kw in desc), 'general')
        issue_counts[matched_kw] += 1
        room = str(t.get('room_number') or t.get('room_id') or '?')
        room_issues[room].append({'kw': matched_kw, 'desc': t.get('description', '')[:80], 'status': t.get('status', '?')})

    # Build alerts list
    alerts = []

    # Pattern: same issue recurring 2+ times → possible systemic failure
    for kw, count in issue_counts.items():
        if count >= 2:
            is_high = any(p in kw for p in ['leak', 'electrical', 'ac', 'heat', 'flood', 'gas'])
            alerts.append({
                'type': 'recurring_issue',
                'issue': kw,
                'count': count,
                'severity': 'high' if is_high else 'medium',
                'title': f'Recurring {kw.title()} Issue',
                'description': f'{count} reports of {kw}-related problems. Possible systemic failure — schedule preventive inspection.',
                'recommendation': f'Dispatch maintenance to inspect all {kw}-related infrastructure.',
            })

    # Pattern: room with 3+ different issues → room needs full inspection
    for room, issues in room_issues.items():
        if len(issues) >= 3:
            kws = list({i['kw'] for i in issues})[:3]
            alerts.append({
                'type': 'room_multiple_issues',
                'room': room,
                'issue_count': len(issues),
                'severity': 'high',
                'title': f'Room {room} — Multiple Issues',
                'description': f'Room {room} has {len(issues)} maintenance reports ({", ".join(kws)}…). May need comprehensive inspection.',
                'recommendation': f'Schedule full room inspection for Room {room} at next guest checkout.',
            })

    # Use Gemini to generate a smart summary if we have enough data
    ai_summary = None
    if maint_tickets:
        context_lines = [
            f"- Room {t.get('room_number','?')}: {t.get('description','')[:60]} (status: {t.get('status','?')})"
            for t in maint_tickets[:12]
        ]
        prompt = (
            "You are the AURA hotel maintenance AI. Analyse these recent maintenance requests and identify "
            "any preventive maintenance actions or patterns the hotel engineering team should know about.\n\n"
            "Recent maintenance tickets:\n" + "\n".join(context_lines) +
            "\n\nReturn a 2-3 sentence insight about patterns or risks. Be concise and actionable."
        )
        try:
            resp = _flash.generate_content(prompt, generation_config=genai.types.GenerationConfig(temperature=0.2, max_output_tokens=200))
            ai_summary = resp.text.strip()
        except Exception:
            ai_summary = None

    return {
        'success': True,
        'generated_at': datetime.utcnow().isoformat(),
        'total_maintenance_tickets': len(maint_tickets),
        'alerts': alerts,
        'ai_summary': ai_summary,
    }
