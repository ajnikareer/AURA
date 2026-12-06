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
