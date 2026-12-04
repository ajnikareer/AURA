from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from firebase_admin import firestore

router = APIRouter()
db = firestore.client()


@router.get('/hotel/{hotel_id}')
async def get_hotel(hotel_id: str):
    doc = db.collection('hotels').document(hotel_id).get()
    if not doc.exists:
        raise HTTPException(404, 'Hotel not found')
    return {'id': doc.id, **doc.to_dict()}


class HotelUpdate(BaseModel):
    hotel_name:    Optional[str] = None
    avatar_id:     Optional[str] = None
    avatar_name:   Optional[str] = None
    brand_color:   Optional[str] = None
    accent_color:  Optional[str] = None
    theme:         Optional[str] = None
    logo_url:      Optional[str] = None
    idle_photo_url:    Optional[str] = None
    speaking_gif_url:  Optional[str] = None
    listening_photo_url: Optional[str] = None


@router.put('/hotel/{hotel_id}')
async def update_hotel(hotel_id: str, update: HotelUpdate):
    data = {k: v for k, v in update.dict().items() if v is not None}
    db.collection('hotels').document(hotel_id).set(data, merge=True)
    return {'success': True}
