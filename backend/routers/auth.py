"""
Room Token Auth
───────────────
POST /api/auth/room-token
  → Issues a signed JWT embedding hotel_id + room_id.
  → QR code on physical room tablet points to guest PWA with token param.
  → room_id is NEVER extracted from URL params or LLM tool args.
  → Only extracted from server-verified JWT — prevents prompt injection & impersonation.

Security audit events are logged to Firestore: hotels/{id}/security_log/{event}
"""

import os, time, secrets, hashlib
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
import jwt   # PyJWT
from firebase_admin import firestore

router = APIRouter()
db     = firestore.client()

ROOM_TOKEN_SECRET = os.getenv("ROOM_TOKEN_SECRET", secrets.token_hex(32))
ROOM_TOKEN_TTL    = int(os.getenv("ROOM_TOKEN_TTL_SECONDS", 86400 * 2))  # 48h default


class RoomTokenRequest(BaseModel):
    hotel_id:   str
    room_id:    str
    qr_secret:  str    # pre-shared per-hotel secret to prevent anyone minting tokens


class RoomTokenResponse(BaseModel):
    token:      str
    expires_at: int
    room_id:    str
    hotel_id:   str


@router.post("/auth/room-token", response_model=RoomTokenResponse)
async def issue_room_token(body: RoomTokenRequest, request: Request):
    """
    Mint a JWT for a specific room.
    Called by hotel admin when generating QR codes.
    The QR embeds: https://guest.aura.hotel/?token=<JWT>
    """
    # Validate the per-hotel QR secret
    hotel_ref  = db.collection("hotels").document(body.hotel_id)
    hotel_snap = hotel_ref.get()
    if not hotel_snap.exists:
        raise HTTPException(404, "Hotel not found")

    hotel_data     = hotel_snap.to_dict()
    hotel_secret   = hotel_data.get("qr_secret") or os.getenv("DEFAULT_QR_SECRET", "aura-demo-qr-secret")
    expected_hash  = hashlib.sha256(hotel_secret.encode()).hexdigest()
    provided_hash  = hashlib.sha256(body.qr_secret.encode()).hexdigest()

    if not secrets.compare_digest(expected_hash, provided_hash):
        # Log the failed attempt
        _log_security_event(body.hotel_id, "INVALID_QR_SECRET", {
            "room_id":   body.room_id,
            "remote_ip": request.client.host if request.client else "unknown",
        })
        raise HTTPException(401, "Invalid QR secret")

    now        = int(time.time())
    expires_at = now + ROOM_TOKEN_TTL

    payload = {
        "iss":      "aura-backend",
        "sub":      f"{body.hotel_id}:{body.room_id}",
        "hotel_id": body.hotel_id,
        "room_id":  body.room_id,
        "iat":      now,
        "exp":      expires_at,
    }

    token = jwt.encode(payload, ROOM_TOKEN_SECRET, algorithm="HS256")

    _log_security_event(body.hotel_id, "ROOM_TOKEN_ISSUED", {
        "room_id":   body.room_id,
        "remote_ip": request.client.host if request.client else "unknown",
        "expires_at": expires_at,
    })

    return RoomTokenResponse(
        token=token, expires_at=expires_at,
        room_id=body.room_id, hotel_id=body.hotel_id,
    )


def verify_room_token(token: str) -> dict:
    """
    Decode and verify a room JWT.
    Returns {"hotel_id": ..., "room_id": ...} or raises HTTPException.
    NEVER accept room_id from any other source — only this function.
    """
    try:
        payload = jwt.decode(token, ROOM_TOKEN_SECRET, algorithms=["HS256"])
        return {
            "hotel_id": payload["hotel_id"],
            "room_id":  payload["room_id"],
        }
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Room token expired — please scan QR again")
    except jwt.InvalidTokenError as e:
        raise HTTPException(401, f"Invalid room token: {e}")


def _log_security_event(hotel_id: str, event_type: str, details: dict):
    """Write a security audit event to Firestore."""
    try:
        db.collection("hotels").document(hotel_id) \
          .collection("security_log").add({
            "event_type": event_type,
            "details":    details,
            "ts":         firestore.SERVER_TIMESTAMP,
        })
    except Exception:
        pass   # never let logging block the main path
