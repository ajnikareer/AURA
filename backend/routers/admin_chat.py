"""
POST /api/admin/chat — AURA Command (Admin AI)

Gemini 2.5 Flash text/REST (not Live audio).
Takes a text message from the hotel admin/GM,
returns a text response with optional tool execution.
"""

import os, json
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import google.generativeai as genai
from firebase_admin import firestore
from datetime import datetime

# Agent definition — single source of truth for Admin AI persona, domain, prompt
from agents.admin import ADMIN_AGENT

router = APIRouter()
db     = firestore.client()

genai.configure(api_key=os.getenv('GOOGLE_API_KEY'))
model = genai.GenerativeModel('gemini-3.5-flash-lite')


class ChatRequest(BaseModel):
    hotel_id:  str
    message:   str
    history:   list = []          # [{role, parts:[{text}]}]
    user_name: Optional[str] = 'Manager'


class ChatResponse(BaseModel):
    reply:          str
    tool_executed:  Optional[str] = None
    data:           Optional[dict] = None


ADMIN_TOOLS = [
    genai.protos.Tool(function_declarations=[
        genai.protos.FunctionDeclaration(
            name='get_property_snapshot',
            description='Get real-time hotel snapshot: occupancy, active tickets, today revenue',
            parameters=genai.protos.Schema(type=genai.protos.Type.OBJECT, properties={})
        ),
        genai.protos.FunctionDeclaration(
            name='get_active_tickets',
            description='Get all open support/service tickets',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                properties={
                    'status': genai.protos.Schema(type=genai.protos.Type.STRING),
                    'priority': genai.protos.Schema(type=genai.protos.Type.STRING),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='check_in_guest',
            description='Check in a guest to a room',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                required=['guest_name','room_number'],
                properties={
                    'guest_name':   genai.protos.Schema(type=genai.protos.Type.STRING),
                    'room_number':  genai.protos.Schema(type=genai.protos.Type.STRING),
                    'nights':       genai.protos.Schema(type=genai.protos.Type.INTEGER),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='check_out_guest',
            description='Check out a guest from a room',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                required=['room_number'],
                properties={
                    'room_number': genai.protos.Schema(type=genai.protos.Type.STRING),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='toggle_menu_item',
            description='Enable or disable a menu item (86 it)',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                required=['item_id','available'],
                properties={
                    'item_id':   genai.protos.Schema(type=genai.protos.Type.STRING),
                    'available': genai.protos.Schema(type=genai.protos.Type.BOOLEAN),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='reassign_ticket',
            description='Reassign a service ticket to a different staff member',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                required=['ticket_id','staff_id'],
                properties={
                    'ticket_id': genai.protos.Schema(type=genai.protos.Type.STRING),
                    'staff_id':  genai.protos.Schema(type=genai.protos.Type.STRING),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='broadcast_to_staff',
            description='Send a broadcast message to all on-duty staff',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                required=['message'],
                properties={
                    'message':  genai.protos.Schema(type=genai.protos.Type.STRING),
                    'priority': genai.protos.Schema(type=genai.protos.Type.STRING),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='get_analytics',
            description='Get revenue, occupancy, and guest satisfaction analytics',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                properties={
                    'period': genai.protos.Schema(type=genai.protos.Type.STRING, description='today|week|month'),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='create_promotion',
            description='Create a limited-time promotion or upsell offer',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                required=['title','description','discount_pct'],
                properties={
                    'title':        genai.protos.Schema(type=genai.protos.Type.STRING),
                    'description':  genai.protos.Schema(type=genai.protos.Type.STRING),
                    'discount_pct': genai.protos.Schema(type=genai.protos.Type.NUMBER),
                    'valid_hours':  genai.protos.Schema(type=genai.protos.Type.INTEGER),
                }
            )
        ),
        genai.protos.FunctionDeclaration(
            name='get_shift_summary',
            description='Get summary of current or previous shift',
            parameters=genai.protos.Schema(
                type=genai.protos.Type.OBJECT,
                properties={
                    'shift': genai.protos.Schema(type=genai.protos.Type.STRING, description='current|previous'),
                }
            )
        ),
    ])
]


def build_admin_system_prompt(config: dict, user_name: str) -> str:
    """Build admin system prompt using ADMIN_AGENT template."""
    return ADMIN_AGENT.build_system_prompt(
        hotel_name = config.get('hotel_name', 'The Grand Hotel'),
        user_name  = user_name,
        today      = datetime.now().strftime('%A, %B %d, %Y %H:%M'),
    )


@router.post('/chat', response_model=ChatResponse)
async def admin_chat(req: ChatRequest):
    # Load hotel config
    try:
        doc = db.collection('hotels').document(req.hotel_id).get()
        config = doc.to_dict() if doc.exists else {'hotel_name': 'The Hotel'}
    except:
        config = {'hotel_name': 'The Hotel'}

    system_prompt = build_admin_system_prompt(config, req.user_name)

    # Build chat history with per-request system_instruction & tools
    history = req.history or []

    req_model = genai.GenerativeModel(
        'gemini-3.5-flash-lite',
        system_instruction=system_prompt,
        tools=ADMIN_TOOLS,
    )
    chat = req_model.start_chat(history=history)

    response = chat.send_message(
        req.message,
        generation_config=genai.types.GenerationConfig(
            temperature=0.3,
            max_output_tokens=512,
        ),
    )

    reply_text   = ''
    tool_executed = None
    tool_data     = None

    # Handle tool calls in response
    for part in response.parts:
        if hasattr(part, 'function_call') and part.function_call:
            fc = part.function_call
            tool_result = await execute_admin_tool(fc.name, dict(fc.args), req.hotel_id)
            tool_executed = fc.name
            tool_data     = tool_result

            # Send tool result back to model
            follow_up = chat.send_message(
                genai.protos.Content(parts=[
                    genai.protos.Part(
                        function_response=genai.protos.FunctionResponse(
                            name=fc.name,
                            response={'result': tool_result}
                        )
                    )
                ])
            )
            for cand in getattr(follow_up, 'candidates', []) or []:
                for fp in getattr(getattr(cand, 'content', None), 'parts', []) or []:
                    if getattr(fp, 'text', None):
                        reply_text += fp.text

        elif hasattr(part, 'text') and part.text:
            reply_text += part.text

    if not reply_text:
        for cand in getattr(response, 'candidates', []) or []:
            for rp in getattr(getattr(cand, 'content', None), 'parts', []) or []:
                if getattr(rp, 'text', None):
                    reply_text += rp.text
        if not reply_text:
            reply_text = 'Done.'

    return ChatResponse(reply=reply_text, tool_executed=tool_executed, data=tool_data)


async def execute_admin_tool(name: str, args: dict, hotel_id: str) -> dict:
    """Execute admin tool and return result dict."""
    try:
        if name == 'get_property_snapshot':
            # Count rooms, tickets, etc.
            tickets = list(db.collection('hotels').document(hotel_id).collection('tickets').where('status','==','open').stream())
            rooms   = list(db.collection('hotels').document(hotel_id).collection('rooms').stream())
            occupied = sum(1 for r in rooms if r.to_dict().get('status') == 'occupied')
            return {
                'total_rooms':    len(rooms),
                'occupied':       occupied,
                'occupancy_pct':  round(occupied / len(rooms) * 100) if rooms else 0,
                'open_tickets':   len(tickets),
                'timestamp':      datetime.now().isoformat(),
            }

        elif name == 'get_active_tickets':
            q = db.collection('hotels').document(hotel_id).collection('tickets')
            status = args.get('status', 'open')
            docs = q.where('status', '==', status).stream()
            tickets = []
            for d in docs:
                td = d.to_dict()
                created = td.get('created_at')
                tickets.append({
                    'id': d.id,
                    'room_id': td.get('room_id', ''),
                    'category': td.get('category', td.get('type', '')),
                    'department': td.get('department', ''),
                    'description': td.get('description', ''),
                    'status': td.get('status', ''),
                    'priority': td.get('priority', 'normal'),
                    'created_at': str(created) if created else '',
                })
            tickets.sort(key=lambda x: x.get('created_at', ''), reverse=True)
            return {'tickets': tickets[:20], 'count': len(tickets)}

        elif name == 'check_in_guest':
            room_ref = db.collection('hotels').document(hotel_id).collection('rooms').document(args['room_number'])
            room_ref.set({
                'guest_name':  args['guest_name'],
                'status':      'occupied',
                'check_in':    firestore.SERVER_TIMESTAMP,
                'nights':      args.get('nights', 1),
            }, merge=True)
            return {'success': True, 'room': args['room_number'], 'guest': args['guest_name']}

        elif name == 'check_out_guest':
            room_ref = db.collection('hotels').document(hotel_id).collection('rooms').document(args['room_number'])
            room_ref.set({'status': 'checkout', 'check_out': firestore.SERVER_TIMESTAMP}, merge=True)
            return {'success': True, 'room': args['room_number']}

        elif name == 'toggle_menu_item':
            item_ref = db.collection('hotels').document(hotel_id).collection('menu').document(args['item_id'])
            item_ref.set({'available': args['available']}, merge=True)
            return {'success': True, 'item_id': args['item_id'], 'available': args['available']}

        elif name == 'broadcast_to_staff':
            broadcast_ref = db.collection('hotels').document(hotel_id).collection('broadcasts').document()
            broadcast_ref.set({
                'message':    args['message'],
                'priority':   args.get('priority', 'normal'),
                'created_at': firestore.SERVER_TIMESTAMP,
            })
            return {'success': True, 'message': 'Broadcast sent to all staff.'}

        elif name == 'get_analytics':
            period = args.get('period', 'today')
            # Simplified analytics — replace with real aggregation queries
            return {
                'period':          period,
                'revenue':         '₹ 84,200',
                'occupancy':       '78%',
                'guest_sat_score': 4.6,
                'orders_today':    43,
                'avg_order_value': '₹ 820',
            }

        elif name == 'create_promotion':
            promo_ref = db.collection('hotels').document(hotel_id).collection('promotions').document()
            promo_ref.set({
                **args,
                'active':     True,
                'created_at': firestore.SERVER_TIMESTAMP,
            })
            return {'success': True, 'promo_id': promo_ref.id}

        elif name == 'get_shift_summary':
            return {
                'shift':          args.get('shift', 'current'),
                'check_ins':      8,
                'check_outs':     5,
                'orders':         31,
                'tickets_opened': 12,
                'tickets_closed': 9,
                'guest_requests': 7,
            }

    except Exception as e:
        print(f'[AURA Admin Tool] {name}: {e}')
        return {'error': str(e)}

    return {'error': 'Unknown tool'}
