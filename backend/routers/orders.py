from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from firebase_admin import firestore

router = APIRouter()
db = firestore.client()


class OrderItem(BaseModel):
    item_id: str
    name: str
    quantity: int
    price: float

class OrderCreate(BaseModel):
    hotel_id: str
    room_number: str
    items: List[OrderItem]
    special_instructions: Optional[str] = ''


@router.post('/orders')
async def create_order(order: OrderCreate):
    total = sum(i.price * i.quantity for i in order.items)
    ref = db.collection('hotels').document(order.hotel_id).collection('orders').document()
    ref.set({
        'room_number':          order.room_number,
        'items':                [i.dict() for i in order.items],
        'special_instructions': order.special_instructions,
        'total':                total,
        'status':               'received',
        'eta_minutes':          25,
        'created_at':           firestore.SERVER_TIMESTAMP,
    })
    return {'order_id': ref.id, 'total': total, 'eta_minutes': 25, 'status': 'received'}


@router.get('/orders/{hotel_id}/{order_id}')
async def get_order(hotel_id: str, order_id: str):
    doc = db.collection('hotels').document(hotel_id).collection('orders').document(order_id).get()
    if not doc.exists:
        raise HTTPException(404, 'Order not found')
    return {'id': doc.id, **doc.to_dict()}


@router.put('/orders/{hotel_id}/{order_id}/status')
async def update_order_status(hotel_id: str, order_id: str, status: str):
    valid = ['received', 'preparing', 'ready', 'on_the_way', 'delivering', 'delivered', 'cancelled']
    if status not in valid:
        raise HTTPException(400, f'Status must be one of {valid}')
    ref = db.collection('hotels').document(hotel_id).collection('orders').document(order_id)
    if not ref.get().exists:
        raise HTTPException(404, 'Order not found')
    ref.update({'status': status, 'updated_at': firestore.SERVER_TIMESTAMP})
    return {'status': status}
