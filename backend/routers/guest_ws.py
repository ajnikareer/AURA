"""
/ws/guest — Gemini 2.5 Flash Live WebSocket proxy

Flow:
  Client (PWA) ──audio──► FastAPI ──audio──► Gemini Live API
  Client (PWA) ◄─audio──  FastAPI ◄─audio──  Gemini Live API

Also handles:
  - Loading hotel system prompt from Firestore
  - Injecting dynamic content signals (menu cards, spa slots, etc.)
  - Sending AI greeting on connect
"""

import os, json, asyncio, base64
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import google.generativeai as genai
from firebase_admin import firestore

router = APIRouter()
db     = firestore.client()

genai.configure(api_key=os.getenv('GOOGLE_API_KEY'))

# ── Gemini model config ───────────────────────────────
LIVE_MODEL    = 'gemini-2.5-flash-preview-native-audio-dialog'
VOICE_NAME    = 'Aoede'   # warm female voice; hotels can configure

GUEST_TOOLS = [
    {'function_declarations': [
        {
            'name': 'get_menu',
            'description': 'Get the hotel restaurant menu items',
            'parameters': {
                'type': 'object',
                'properties': {
                    'category': {'type': 'string', 'description': 'e.g. starters, mains, desserts, beverages'}
                }
            }
        },
        {
            'name': 'place_order',
            'description': 'Place a food/beverage order for the guest room',
            'parameters': {
                'type': 'object',
                'required': ['items'],
                'properties': {
                    'items': {
                        'type': 'array',
                        'items': {
                            'type': 'object',
                            'properties': {
                                'item_id':  {'type': 'string'},
                                'name':     {'type': 'string'},
                                'quantity': {'type': 'integer'},
                                'price':    {'type': 'number'},
                            }
                        }
                    },
                    'special_instructions': {'type': 'string'}
                }
            }
        },
        {
            'name': 'book_spa',
            'description': 'Book a spa treatment slot for the guest',
            'parameters': {
                'type': 'object',
                'required': ['treatment', 'date', 'time'],
                'properties': {
                    'treatment': {'type': 'string'},
                    'date':      {'type': 'string'},
                    'time':      {'type': 'string'},
                }
            }
        },
        {
            'name': 'get_spa_availability',
            'description': 'Get available spa slots for a date',
            'parameters': {
                'type': 'object',
                'required': ['date'],
                'properties': {
                    'date': {'type': 'string', 'description': 'YYYY-MM-DD'}
                }
            }
        },
        {
            'name': 'raise_housekeeping_ticket',
            'description': 'Raise a housekeeping or maintenance request',
            'parameters': {
                'type': 'object',
                'required': ['issue_type', 'description'],
                'properties': {
                    'issue_type':  {'type': 'string', 'enum': ['housekeeping','maintenance','amenity_request','complaint','other']},
                    'description': {'type': 'string'},
                    'priority':    {'type': 'string', 'enum': ['low','medium','high']}
                }
            }
        },
        {
            'name': 'get_hotel_info',
            'description': 'Get hotel amenity information — pool hours, restaurant timings, gym, etc.',
            'parameters': {
                'type': 'object',
                'properties': {
                    'topic': {'type': 'string', 'description': 'e.g. pool, gym, restaurant, checkout, wifi'}
                }
            }
        },
        {
            'name': 'request_checkout',
            'description': 'Initiate late checkout or express checkout request',
            'parameters': {
                'type': 'object',
                'properties': {
                    'type':          {'type': 'string', 'enum': ['express','late']},
                    'checkout_time': {'type': 'string', 'description': 'Requested time for late checkout'}
                }
            }
        },
    ]}
]


async def load_hotel_config(hotel_id: str) -> dict:
    """Load hotel config + system prompt from Firestore."""
    try:
        doc = db.collection('hotels').document(hotel_id).get()
        if doc.exists:
            return doc.to_dict()
    except Exception as e:
        print(f'[AURA] Firestore load failed: {e}')
    # Fallback defaults
    return {
        'hotel_name':   'The Grand Hotel',
        'avatar_name':  'Mira',
        'brand_color':  '#1EC8B0',
        'amenities':    {'pool': 'Open 6am–10pm', 'gym': 'Open 24hrs', 'restaurant': 'Open 7am–11pm'},
        'menu_summary': 'Indian, continental, and local cuisine available.',
    }


def build_system_prompt(config: dict, room_number: str) -> str:
    return f"""You are {config.get('avatar_name','Mira')}, the AI concierge at {config.get('hotel_name','The Grand Hotel')}.

IDENTITY:
- Warm, professional, helpful — like a 5-star human concierge
- Voice-first: keep responses SHORT (1–2 sentences spoken). Never read lists.
- Current guest: Room {room_number}
- Language: Respond in the same language the guest uses. Use natural Hinglish if the guest mixes Hindi/English.

CAPABILITIES (use these tools):
- Room dining: get_menu, place_order
- Spa: get_spa_availability, book_spa
- Requests: raise_housekeeping_ticket
- Info: get_hotel_info
- Checkout: request_checkout

HOTEL INFO:
- Name: {config.get('hotel_name','The Grand Hotel')}
- Amenities: {json.dumps(config.get('amenities', {}))}
- Menu: {config.get('menu_summary','')}

TOOL USAGE RULES:
- Always confirm an order with the guest BEFORE calling place_order
- For spa booking, first call get_spa_availability, then confirm slot with guest
- After placing an order, give the ETA optimistically (e.g. "about 25 minutes")

ABSOLUTE LIMITS:
- Never quote specific prices unless you get them from the menu tool
- Never promise things outside your tools
- Never ask for payment card details

GREETING (on session start):
Say warmly: "Namaste, welcome to {config.get('hotel_name','the hotel')}. I'm {config.get('avatar_name','Mira')}, your personal concierge. How may I make your stay special today?"
"""


@router.websocket('/ws/guest')
async def guest_websocket(ws: WebSocket, hotel_id: str = 'demo', room: str = '101'):
    await ws.accept()

    config = await load_hotel_config(hotel_id)
    system_prompt = build_system_prompt(config, room)

    # State
    audio_buffer = []
    is_listening = False

    try:
        # Connect to Gemini Live
        live_config = {
            'response_modalities': ['AUDIO'],
            'speech_config': {
                'voice_config': {'prebuilt_voice_config': {'voice_name': VOICE_NAME}}
            },
            'system_instruction': {'parts': [{'text': system_prompt}]},
            'tools': GUEST_TOOLS,
        }

        async with genai.live.connect(model=LIVE_MODEL, config=live_config) as gemini_session:

            # Send initial greeting trigger
            await gemini_session.send(input='[SESSION_START]', end_of_turn=True)

            async def receive_from_gemini():
                """Forward Gemini responses to the client."""
                async for response in gemini_session:
                    if response.server_content:
                        for part in response.server_content.model_turn.parts:
                            if hasattr(part, 'inline_data') and part.inline_data:
                                # Audio chunk — forward to client
                                audio_b64 = base64.b64encode(part.inline_data.data).decode()
                                await ws.send_json({'type': 'audio_chunk', 'audio_b64': audio_b64})

                            if hasattr(part, 'text') and part.text:
                                # Text transcript
                                await ws.send_json({'type': 'transcript', 'role': 'assistant', 'text': part.text})

                                # Detect content signals in text for dynamic zone
                                content_signal = extract_content_signal(part.text)
                                if content_signal:
                                    await ws.send_json({'type': 'dynamic_content', 'content': content_signal})

                    if response.tool_call:
                        # Handle tool calls
                        result = await handle_tool_call(response.tool_call, hotel_id, room)
                        await gemini_session.send(input=result, end_of_turn=True)

                    if getattr(response, 'server_content', None) and getattr(response.server_content, 'turn_complete', False):
                        await ws.send_json({'type': 'audio_done'})

            # Start receiving from Gemini in background
            gemini_task = asyncio.create_task(receive_from_gemini())

            # Main loop: receive from client
            while True:
                data = json.loads(await ws.receive_text())
                msg_type = data.get('type')

                if msg_type == 'audio_chunk':
                    audio_data = base64.b64decode(data['audio_b64'])
                    await gemini_session.send(input={'mime_type': 'audio/pcm', 'data': audio_data})

                elif msg_type == 'start_listening':
                    is_listening = True

                elif msg_type == 'stop_listening':
                    is_listening = False
                    # Signal end of user turn
                    await gemini_session.send(input='', end_of_turn=True)

                elif msg_type == 'text_message':
                    text = data.get('text', '')
                    await ws.send_json({'type': 'transcript', 'role': 'user', 'text': text})
                    await gemini_session.send(input=text, end_of_turn=True)

                elif msg_type == 'session_config':
                    pass   # already loaded at connect

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f'[AURA WS] Error: {e}')
        try:
            await ws.send_json({'type': 'error', 'message': str(e)})
        except:
            pass


async def handle_tool_call(tool_call, hotel_id: str, room: str) -> dict:
    """Execute tool calls from Gemini and return results."""
    results = []
    for fc in tool_call.function_calls:
        name = fc.name
        args = dict(fc.args)
        result = await execute_tool(name, args, hotel_id, room)
        results.append({'id': fc.id, 'name': name, 'response': result})
    return {'tool_response': {'function_responses': results}}


async def execute_tool(name: str, args: dict, hotel_id: str, room: str) -> dict:
    """Execute a single tool and return result."""
    try:
        if name == 'get_menu':
            # Fetch from Firestore
            menu_ref = db.collection('hotels').document(hotel_id).collection('menu')
            cat = args.get('category')
            if cat:
                docs = menu_ref.where('category', '==', cat).stream()
            else:
                docs = menu_ref.stream()
            items = [{'id': d.id, **d.to_dict()} for d in docs]
            return {'items': items, 'currency': 'INR'}

        elif name == 'place_order':
            order_ref = db.collection('hotels').document(hotel_id).collection('orders').document()
            order_data = {
                'room_number': room,
                'items':       args.get('items', []),
                'special_instructions': args.get('special_instructions', ''),
                'status':      'received',
                'eta_minutes': 25,
                'created_at':  firestore.SERVER_TIMESTAMP,
            }
            order_ref.set(order_data)
            # Create staff ticket
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_ref.set({
                'type':        'room_dining',
                'room_number': room,
                'order_id':    order_ref.id,
                'status':      'open',
                'priority':    'medium',
                'created_at':  firestore.SERVER_TIMESTAMP,
            })
            return {'success': True, 'order_id': order_ref.id, 'eta_minutes': 25}

        elif name == 'get_spa_availability':
            # Simplified: return mock slots (replace with real Firestore query)
            date = args.get('date', 'today')
            slots = [
                {'time': '10:00 AM', 'status': 'available'},
                {'time': '11:30 AM', 'status': 'booked'},
                {'time': '2:00 PM',  'status': 'available'},
                {'time': '3:30 PM',  'status': 'available'},
                {'time': '5:00 PM',  'status': 'available'},
            ]
            return {'date': date, 'slots': slots}

        elif name == 'book_spa':
            booking_ref = db.collection('hotels').document(hotel_id).collection('spa_bookings').document()
            booking_ref.set({
                'room_number': room,
                'treatment':   args.get('treatment'),
                'date':        args.get('date'),
                'time':        args.get('time'),
                'status':      'confirmed',
                'created_at':  firestore.SERVER_TIMESTAMP,
            })
            return {'success': True, 'booking_id': booking_ref.id}

        elif name == 'raise_housekeeping_ticket':
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_ref.set({
                'type':        args.get('issue_type', 'housekeeping'),
                'description': args.get('description', ''),
                'priority':    args.get('priority', 'medium'),
                'room_number': room,
                'status':      'open',
                'created_at':  firestore.SERVER_TIMESTAMP,
            })
            return {'success': True, 'ticket_id': ticket_ref.id}

        elif name == 'get_hotel_info':
            doc = db.collection('hotels').document(hotel_id).get()
            if doc.exists:
                data = doc.to_dict()
                topic = args.get('topic', 'general')
                info = data.get('amenities', {}).get(topic) or data.get('info', {}).get(topic) or 'Please check with the front desk.'
                return {'topic': topic, 'info': info}
            return {'info': 'Please check with our front desk for details.'}

        elif name == 'request_checkout':
            ticket_ref = db.collection('hotels').document(hotel_id).collection('tickets').document()
            ticket_ref.set({
                'type':          'checkout',
                'checkout_type': args.get('type', 'express'),
                'checkout_time': args.get('checkout_time', ''),
                'room_number':   room,
                'status':        'open',
                'priority':      'high',
                'created_at':    firestore.SERVER_TIMESTAMP,
            })
            return {'success': True, 'message': 'Checkout request sent to front desk.'}

    except Exception as e:
        print(f'[AURA Tool] {name} failed: {e}')
        return {'error': str(e)}

    return {'error': 'Unknown tool'}


def extract_content_signal(text: str) -> dict | None:
    """
    Look for signals in AI text to update the dynamic content zone.
    In production, Gemini should emit structured signals via a dedicated tool.
    This is a simple keyword fallback.
    """
    text_lower = text.lower()
    if any(w in text_lower for w in ['menu', 'dish', 'food', 'order', 'eat', 'dining']):
        return {'type': 'menu', 'items': []}   # frontend fetches actual items
    if any(w in text_lower for w in ['spa', 'massage', 'treatment', 'wellness']):
        return {'type': 'spa_slots', 'slots': []}
    return None
