from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from firebase_admin import firestore

router = APIRouter()
db = firestore.client()


class TicketCreate(BaseModel):
    hotel_id:    str
    room_number: str
    type:        str   # housekeeping|maintenance|room_dining|checkout|amenity_request
    description: str
    priority:    Optional[str] = 'medium'


@router.get('/tickets/{hotel_id}')
async def list_tickets(hotel_id: str, status: str = 'open'):
    docs = (
        db.collection('hotels').document(hotel_id).collection('tickets')
        .where('status', '==', status)
        .order_by('created_at', direction='DESCENDING')
        .limit(50)
        .stream()
    )
    return [{'id': d.id, **d.to_dict()} for d in docs]


@router.post('/tickets')
async def create_ticket(ticket: TicketCreate):
    ref = db.collection('hotels').document(ticket.hotel_id).collection('tickets').document()
    ref.set({
        'room_number': ticket.room_number,
        'type':        ticket.type,
        'description': ticket.description,
        'priority':    ticket.priority,
        'status':      'open',
        'created_at':  firestore.SERVER_TIMESTAMP,
    })
    return {'ticket_id': ref.id}


@router.put('/tickets/{hotel_id}/{ticket_id}')
async def update_ticket(hotel_id: str, ticket_id: str, status: str, assigned_to: Optional[str] = None):
    update = {'status': status}
    if assigned_to:
        update['assigned_to'] = assigned_to
    db.collection('hotels').document(hotel_id).collection('tickets').document(ticket_id).update(update)
    return {'success': True}
