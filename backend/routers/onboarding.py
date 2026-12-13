"""
AI Photo / PDF Onboarding via Gemini Vision
────────────────────────────────────────────
POST /api/admin/import-parse
  → Accepts multipart/form-data: file (image/PDF) + target (menu|services|rooms|staff) + hotel_id
  → Sends to Gemini 2.5 Flash (multimodal) with strict JSON schema
  → Returns { items: [...] } for preview — does NOT write to Firestore

POST /api/admin/import-commit
  → Accepts { hotel_id, target, items } after user reviews/edits
  → Batch-writes to Firestore; for staff target, provisions Firebase Auth accounts
"""

import os, json, base64, re
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Header, Depends
from pydantic import BaseModel
from typing import Optional
import google.generativeai as genai
from firebase_admin import auth as fb_auth, firestore
import random, string

router = APIRouter()
db     = firestore.client()

genai.configure(api_key=os.getenv('GOOGLE_API_KEY'))
model  = genai.GenerativeModel('gemini-3.5-flash-lite')


# ── Helpers ────────────────────────────────────────────────────────────────

def _verify_admin(token: str, hotel_id: str) -> str:
    """Verify Firebase ID token and return uid. Raises 401 if invalid."""
    try:
        decoded = fb_auth.verify_id_token(token.replace('Bearer ', ''))
        return decoded['uid']
    except Exception as e:
        raise HTTPException(status_code=401, detail=f'Unauthorized: {e}')


def _gen_password() -> str:
    digits = random.randint(1000, 9999)
    return f'Aura@{digits}'


SCHEMA_PROMPTS = {
    'menu': """Extract ALL food and drink items from this image/document.
Return ONLY a valid JSON array (no markdown, no explanation) in this exact format:
[
  {
    "name": "Item Name",
    "category": "Starters|Main Course|Beverages|Desserts|Breads|Rice|Chinese|Continental|Other",
    "price": 299,
    "description": "Brief description or empty string",
    "dietary_tags": ["veg", "jain", "vegan", "non-veg", "contains-nuts", "gluten-free"],
    "available": true
  }
]
dietary_tags: include "veg" for vegetarian, "non-veg" for non-vegetarian, "jain" if jain-friendly.
price must be a number (no currency symbol). If unclear, estimate from context.""",

    'services': """Extract ALL hotel services (spa, wellness, tours, activities, rentals, etc.) from this document.
Return ONLY a valid JSON array (no markdown) in this exact format:
[
  {
    "name": "Service Name",
    "category": "Spa & Wellness|Adventure|Tours|Fitness|Business|Others",
    "price": 1500,
    "duration_min": 60,
    "description": "Brief description or empty string"
  }
]
price must be a number. duration_min is session duration in minutes (0 if not applicable).""",

    'rooms': """Extract ALL room types/numbers from this document or image.
Return ONLY a valid JSON array (no markdown) in this exact format:
[
  {
    "room_number": "101",
    "floor": 1,
    "category_name": "Deluxe|Suite|Standard|Presidential|Superior|Other"
  }
]
If floor is not specified, infer from first digit of room number.""",

    'staff': """Extract ALL staff members from this roster/document.
Return ONLY a valid JSON array (no markdown) in this exact format:
[
  {
    "name": "Full Name",
    "mobile": "9876543210",
    "department": "Housekeeping|F&B|Maintenance|Front Desk|Kitchen|Security|Management|Concierge",
    "role": "Job title or role"
  }
]
mobile must be 10 digits (no spaces, no +91). If not available, use "0000000000".""",
}


# ── Parse endpoint ─────────────────────────────────────────────────────────

@router.post('/import-parse')
async def import_parse(
    file:        UploadFile = File(...),
    target:      str        = Form(...),   # menu | services | rooms | staff
    hotel_id:    str        = Form('demo-hotel'),
    authorization: Optional[str] = Header(None),
):
    if target not in SCHEMA_PROMPTS:
        raise HTTPException(status_code=400, detail=f'Invalid target: {target}. Must be menu|services|rooms|staff')

    # Read file bytes
    content = await file.read()
    if len(content) > 20 * 1024 * 1024:   # 20MB limit
        raise HTTPException(status_code=413, detail='File too large (max 20MB)')

    mime_type = file.content_type or 'image/jpeg'

    # Build Gemini multimodal request
    prompt = SCHEMA_PROMPTS[target]

    try:
        part = {
            'inline_data': {
                'mime_type': mime_type,
                'data': base64.b64encode(content).decode(),
            }
        }
        response = model.generate_content(
            [prompt, part],
            generation_config=genai.types.GenerationConfig(
                temperature=0.1,
                max_output_tokens=4096,
            )
        )
        raw = response.text.strip()

        # Strip markdown code fences if present
        raw = re.sub(r'^```(?:json)?\s*', '', raw)
        raw = re.sub(r'\s*```$', '', raw)
        raw = raw.strip()

        items = json.loads(raw)
        if not isinstance(items, list):
            raise ValueError('Response is not a JSON array')

        return {'success': True, 'target': target, 'items': items, 'count': len(items)}

    except json.JSONDecodeError as e:
        raise HTTPException(status_code=422, detail=f'Gemini returned invalid JSON: {e}. Raw: {raw[:300]}')
    except Exception as e:
        raise HTTPException(status_code=500, detail=f'Gemini Vision error: {e}')


# ── Commit endpoint ────────────────────────────────────────────────────────

class CommitRequest(BaseModel):
    hotel_id:  str
    target:    str    # menu | services | rooms | staff
    items:     list


@router.post('/import-commit')
async def import_commit(req: CommitRequest, authorization: Optional[str] = Header(None)):
    if req.target not in SCHEMA_PROMPTS:
        raise HTTPException(status_code=400, detail=f'Invalid target: {req.target}')

    hotel_ref = db.collection('hotels').document(req.hotel_id)
    created, skipped = 0, 0

    if req.target == 'menu':
        coll = hotel_ref.collection('menu')
        for item in req.items:
            try:
                doc = coll.document()
                doc.set({
                    'name':         item.get('name', 'Item'),
                    'category':     item.get('category', 'Other'),
                    'price':        float(item.get('price', 0)),
                    'description':  item.get('description', ''),
                    'dietary_tags': item.get('dietary_tags', []),
                    'available':    bool(item.get('available', True)),
                })
                created += 1
            except Exception:
                skipped += 1

    elif req.target == 'services':
        coll = hotel_ref.collection('services')
        hotel_snap = hotel_ref.get()
        hotel_data = hotel_snap.to_dict() if hotel_snap.exists else {}
        existing_custom = list(hotel_data.get('custom_services') or [])
        existing_names = {c.get('name', '').strip().lower() for c in existing_custom}
        for idx, item in enumerate(req.items):
            try:
                svc_name = item.get('name', 'Service')
                svc_cat  = item.get('category', 'Others')
                svc_price = float(item.get('price', 0))
                svc_dur  = int(item.get('duration_min', 0))
                svc_desc = item.get('description', '')
                doc = coll.document()
                doc.set({
                    'name':         svc_name,
                    'category':     svc_cat,
                    'price':        svc_price,
                    'duration_min': svc_dur,
                    'description':  svc_desc,
                    'available':    True,
                })
                # Also sync to hotels/{hotel_id}.custom_services so Services.jsx shows them immediately
                if svc_name.strip().lower() not in existing_names:
                    price_lbl = 'Complimentary' if svc_price == 0 else f'₹{int(svc_price)}'
                    dur_lbl = f' · {svc_dur} min' if svc_dur else ''
                    icon_id = 'pool' if 'pool' in svc_name.lower() else 'wifi' if 'wi-fi' in svc_name.lower() or 'wifi' in svc_name.lower() else 'gym' if 'fitness' in svc_name.lower() or 'yoga' in svc_name.lower() else 'spa' if 'massage' in svc_name.lower() or 'reflexology' in svc_name.lower() else 'star'
                    existing_custom.append({
                        'id': f'custom_{int(datetime.now().timestamp() * 1000)}_{idx}' if 'datetime' in globals() else f'custom_{random.randint(10000,99999)}_{idx}',
                        'icon': icon_id,
                        'name': svc_name,
                        'description': f'{svc_desc} ({svc_cat} · {price_lbl}{dur_lbl})'.strip(),
                    })
                    existing_names.add(svc_name.strip().lower())
                created += 1
            except Exception:
                skipped += 1
        hotel_ref.set({'custom_services': existing_custom}, merge=True)

    elif req.target == 'rooms':
        coll = hotel_ref.collection('rooms')
        cat_coll = hotel_ref.collection('room_categories')
        cat_map = {}
        for cdoc in cat_coll.stream():
            cdata = cdoc.to_dict() or {}
            cname = (cdata.get('name') or '').strip().lower()
            if cname:
                cat_map[cname] = cdoc.id
        for item in req.items:
            try:
                room_num = str(item.get('room_number', '')).strip()
                if not room_num:
                    skipped += 1
                    continue
                cat_name = (item.get('category_name') or 'Standard').strip()
                cat_key = cat_name.lower()
                if cat_key not in cat_map:
                    new_cat = cat_coll.document()
                    new_cat.set({
                        'name': cat_name,
                        'description': f'{cat_name} rooms',
                        'max_occupancy': 2,
                        'base_rate': 0,
                        'features': [],
                    })
                    cat_map[cat_key] = new_cat.id
                doc = coll.document(room_num)
                doc.set({
                    'room_number':   room_num,
                    'floor':         int(item.get('floor', 1)),
                    'category_id':   cat_map[cat_key],
                    'category_name': cat_name,
                    'status':        'available',
                }, merge=True)
                created += 1
            except Exception:
                skipped += 1

    elif req.target == 'staff':
        # Provision Firebase Auth accounts for each staff member
        provisioned = []
        for item in req.items:
            try:
                name    = item.get('name', 'Staff')
                mobile  = str(item.get('mobile', '0000000000')).strip()
                dept    = item.get('department', 'General')
                role    = item.get('role', 'Staff')
                email   = f"{mobile}@{req.hotel_id}.aura"
                password = _gen_password()

                # Create or reuse Firebase Auth user, then always upsert Firestore staff doc
                new_pwd = None
                try:
                    user = fb_auth.create_user(email=email, password=password, display_name=name)
                    uid  = user.uid
                    new_pwd = password
                except Exception:
                    try:
                        user = fb_auth.get_user_by_email(email)
                        uid  = user.uid
                    except Exception:
                        uid  = f"staff_{mobile}"

                # Write to Firestore
                staff_doc = {
                    'name':         name,
                    'mobile':       mobile,
                    'email':        email,
                    'department':   dept,
                    'role':         role,
                    'status':       'available',
                    'active_tasks': 0,
                    'hotel_id':     req.hotel_id,
                }
                if new_pwd:
                    staff_doc['auth_password'] = new_pwd
                elif mobile in ('9999999999', '9876543210'):
                    staff_doc['auth_password'] = 'Aura@2024'
                hotel_ref.collection('staff').document(uid).set(staff_doc, merge=True)
                provisioned.append({'name': name, 'email': email, 'password': password, 'department': dept})
                created += 1
            except Exception:
                skipped += 1

        return {'success': True, 'target': req.target, 'created': created, 'skipped': skipped, 'credentials': provisioned}

    return {'success': True, 'target': req.target, 'created': created, 'skipped': skipped}
