# AURA V2 — Feature Overview & Post-Deployment Validation Guide

AURA is a multi-tenant hospitality OS that connects hotel guests, staff, kitchen, and management through AI-powered voice and real-time workflows. This document describes every feature built in V2 and how to validate each one after deployment.

---

## What AURA V2 Is

Four separate apps that talk to one backend and one Firestore database:

| App | URL target | Who uses it |
|---|---|---|
| Guest PWA | `aura-guest.web.app` | Hotel guests (accessed via QR code in room) |
| Admin Web | `aura-admin.web.app` | Hotel manager / front desk |
| Staff App | `aura-staff.web.app` | Housekeeping, maintenance, F&B staff |
| KDS | `aura-kds.web.app` | Kitchen display |

The backend is a FastAPI service on Cloud Run. All four apps share one Firestore database scoped by `hotel_id`.

Demo hotel ID: `demo-hotel`
Demo credentials: `staff@demo-hotel.com / aura@2024` · `admin@demo-hotel.com / aura@2024` · `kitchen@demo-hotel.com / aura@2024`

---

## Guest PWA

### Voice AI Concierge (Mira)
The guest talks to Mira via push-to-talk. Mira is a Gemini 2.5 Flash Live agent.

**How to validate:**
1. Open `https://aura-guest.web.app/?hotel=demo-hotel&room=304`
2. The status bar should show a green dot (AI connected). If yellow/red, the backend WebSocket is unreachable.
3. Hold the PTT button and say "What's the WiFi password?" — Mira should answer instantly from the hotel config (no tool call, sub-100ms response).
4. Hold PTT and say "I want to order Dal Makhani and two Butter Naans" — Mira should confirm the order and an order card should appear in Firestore under `hotels/demo-hotel/orders`.
5. Hold PTT and say "Book a spa at 3pm tomorrow" — Mira should check availability, confirm, and write to `hotels/demo-hotel/spa_bookings`.
6. Hold PTT and say "My AC is not working" — a ticket should appear in Firestore under `hotels/demo-hotel/tickets` with type `maintenance`.
7. Hold PTT and say "I need a doctor, emergency" — Mira should immediately create a `critical` ticket and a `staff_alerts` document without asking follow-up questions.

### TTFB Latency Badge
Every PTT turn shows a colored badge: green < 500ms, yellow 500–700ms, red > 700ms.

**Validate:** Complete any voice turn. Badge appears in the status bar. Tap it to see last 5 turns with model and total latency breakdown.

### Order Tracking
After an order is placed, the Dynamic Content Zone transitions to a live tracking view.

**Validate:** Place a food order via voice. The DCZ should show "Received" step highlighted. Go to the Staff App, advance the order to "Preparing" — the Guest PWA should update live without refresh.

### DND Toggle
**Validate:** Tap the 🔔 button above PTT — it turns red and says "DND On". Then say "Send housekeeping" — Mira should decline and mention DND is active. Tap again to disable. Try housekeeping request again — it should succeed.

### Light / Dark Mode
**Validate:** Default is light mode. Tap the 🌙 icon in the status bar to switch to dark. Refresh — it should remember the preference.

### Barge-In
**Validate:** While Mira is speaking a long response, press PTT to interrupt. Mira should stop immediately and start listening.

---

## Admin Web

Login at `https://aura-admin.web.app` with `admin@demo-hotel.com / aura@2024`.

### Dashboard
Shows open tickets, recent orders, and live counts.

**Validate:** Create a ticket from the Guest PWA. It should appear on the Dashboard within seconds (real-time Firestore listener).

### Tickets
Full ticket list with status filters.

**Validate:** Open a ticket in the list. Change its status to "resolved". The ticket should disappear from the open filter and the Dashboard count should drop.

### Menu Management
Add, edit, enable/disable menu items.

**Validate:** Disable "Dal Makhani". Go to Guest PWA and ask "Is Dal Makhani available?" — Mira should say it's not available. Re-enable it and verify the response changes.

### Settings — Hotel Services Compendium
Admin configures all hotel services (WiFi, Pool, Gym, Restaurant, Spa, Checkout, Parking, Room Service, Bar, Business Center). Each service has a toggle and property-specific fields. There is also a "Custom Services" section for unique property features.

**Validate:**
1. Go to Settings → WiFi service → change the password to `testpass123` → Save Services.
2. Go to Guest PWA → ask "What's the WiFi password?" → Mira should say `testpass123` without any delay (it's injected into the system prompt, not fetched via tool call).
3. Go back to Settings → add a Custom Service named "Beach Bonfire" with description "Every Friday at 7pm on the north beach" → Save.
4. Ask Mira "Is there a bonfire tonight?" — she should answer using the custom service data.

### Analytics
Live dashboard with KPI cards, ticket breakdown charts, SLA compliance, and activity feed.

**Validate:** Open Analytics page. KPI cards should show real counts matching Firestore data. Create a few tickets from the Guest PWA — counts should update live.

### Guests (Check-In)
Room grid + check-in form + QR code generation.

**Validate:**
1. Open Guests page. Room grid should show 20 rooms with occupied/available status from Firestore.
2. Click an available room. Fill in guest name, dates, select "Anniversary" occasion, check "Vegetarian" dietary pref.
3. Click Check In — Firestore `hotels/demo-hotel/rooms/{roomNumber}` should update with the guest data.
4. Click Generate QR — a QR code image should appear pointing to the guest PWA URL with hotel + room params.
5. Click Check Out — room status should revert to available.

### Staff Management
Add and remove staff members.

**Validate:**
1. Open Staff page — should show pre-seeded demo staff from Firestore.
2. Add a new staff member: name "Test Staff", email "test@demo-hotel.com", department "Housekeeping", role "Staff".
3. The new entry should appear in the list immediately.
4. Click Remove — entry disappears.

### AURA Command (Admin Voice AI)
Voice AI panel always visible on the right side of the Admin Web. Click 🎙 to switch to voice mode, hold PTT to speak.

**Validate:**
1. Switch to voice mode.
2. Hold PTT and say "Show me all open tickets" — the AI should respond with a live count from Firestore.
3. Say "Send an alert to housekeeping: VIP guest arriving in Room 205" — a `staff_alerts` document should be created in Firestore.
4. Switch back to text mode (💬 button) and type "What are the top menu items?" — text chat should still work.

---

## Staff App

Login at `https://aura-staff.web.app` or use the ⚡ Demo Login button on the login screen.

### Ticket Feed
Real-time list of open tickets assigned to this hotel.

**Validate:**
1. Create a housekeeping ticket from the Guest PWA ("Send housekeeping please").
2. It should appear in the Staff App ticket feed within 2 seconds.
3. Tap the ticket → change status to "In Progress" → "Resolved".
4. Ticket should disappear from the open filter.

### Order Feed
Room service queue for F&B staff.

**Validate:**
1. Place a food order from the Guest PWA.
2. Go to Staff App → tap 🍽 Orders button in the ticket feed header.
3. The order should appear in the queue.
4. Tap "Start Preparing" → status advances.
5. Go back to Guest PWA — the tracking view should update.
6. Advance through all steps to "Delivered".

### Push Notifications
Staff devices save their FCM token to Firestore on login. High-priority tickets and emergencies trigger a push.

**Validate:**
1. Log in to the Staff App on a real device (not simulator).
2. Grant notification permission when prompted.
3. Check Firestore `fcm_tokens` collection — a document should exist for the logged-in user's UID.
4. From the Guest PWA, say "I need a doctor, emergency" — the Staff App should receive a push notification within seconds.

---

## KDS (Kitchen Display System)

Open `https://aura-kds.web.app` — no login required.

### Live Order Queue
Orders appear in real-time as guests place them.

**Validate:**
1. Place a food order from the Guest PWA.
2. The order should appear on the KDS within 2 seconds.
3. Order card shows: room number, item names with quantities, any dietary badges (Jain / Vegan / No Onion / etc.), elapsed time.
4. Tap "Bump" to mark an order as ready — it should leave the queue.

### Dietary Badges
Dietary flags are parsed server-side when the order is placed.

**Validate:** Ask Mira to order something "without onion and garlic, I'm Jain". The KDS card should show both a 🟢 Jain badge and a 🧅 No Onion/Garlic badge.

### Kitchen Voice AI (Chef)
Separate Gemini Live agent scoped to kitchen operations.

**Validate:** Hold the KDS PTT and say "How many orders are pending?" — the Kitchen AI should answer from live Firestore data.

---

## Multi-Agent Isolation

AURA runs three completely isolated Gemini Live agents. Each has its own system prompt, tool set, and WebSocket endpoint.

| Agent | Endpoint | Persona | Tools |
|---|---|---|---|
| Guest AI (Mira) | `/ws/guest` | Concierge | place_order, book_spa, raise_housekeeping_ticket, get_hotel_info, get_menu, get_spa_availability, emergency_escalate |
| Admin AI (AURA Command) | `/ws/admin-voice` | Operations assistant | get_tickets, update_ticket, get_active_orders, get_analytics, update_menu_item, get_staff_assignments, send_staff_alert, generate_report |
| Kitchen AI (Chef) | `/ws/kds-voice` | Kitchen assistant | get_pending_orders, bump_order, get_kitchen_stats |

**Validate isolation:** Ask Mira something admin-only like "Show me all hotel tickets" — she should not be able to do it. Ask the Admin AI to place a food order — it should not have that capability.

---

## Security

- Room JWT: Guest app URL carries a signed JWT (`?token=...`). The backend validates it; `room_id` is extracted from the token, never from the URL param or from anything the AI returns. Prevents room spoofing.
- Turn epoch: Each PTT turn gets an epoch number. If the guest barges in mid-response, the old turn is marked stale and any destructive tool calls (place_order, book_spa, etc.) from it are silently dropped.
- DND: Backend reads the room's `dnd` field before creating housekeeping/amenity tickets. Mira asks the guest to disable DND first if it's on.
- Spa double-booking: Before writing a booking, the backend queries existing confirmed bookings for the same date+time and rejects duplicates.

---

## End-to-End Demo Flow

1. **Admin** logs into Admin Web → goes to Settings → confirms WiFi password is "welcome2024" and pool hours are set.
2. **Admin** goes to Guests → checks in a guest to Room 304 with occasion "Birthday".
3. **Guest** opens `https://aura-guest.web.app/?hotel=demo-hotel&room=304` → asks "What's the WiFi password?" (instant answer from config).
4. **Guest** orders "Dal Makhani and a Masala Chai" → sees order confirmed in DCZ.
5. **Staff** sees the order in the Staff App Order Feed → taps "Start Preparing".
6. **Guest** sees the tracking view update to "Preparing" live.
7. **Kitchen** sees the order on the KDS with dietary info.
8. **Staff** advances order to "Ready" → "Delivered".
9. **Guest** DCZ shows "Delivered".
10. **Admin** opens Analytics → sees the order counted, ticket SLA metrics live.

Total round trip: order placed to kitchen display — under 3 seconds.
