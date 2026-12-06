# AURA Feature Audit — Planned vs Built
**Date:** 2026-12-04 | **Auditor:** Claude (strict codebase check) | **Total features:** 201

Legend: ✅ BUILT · ⚠️ PARTIAL · ❌ NOT BUILT

---

## 1. GUEST PWA (G-001 to G-074)

### Core Voice Interface
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| G-001 | Voice-first Gemini Live interface | ✅ | Full 24kHz PCM bidirectional audio |
| G-002 | Hold-to-talk (PTT) button | ✅ | PTTButton component |
| G-003 | Barge-in cancel | ✅ | playerRef.stop() on new PTT press |
| G-004 | Pre-warmed session (zero cold-start) | ✅ | connect() on mount via useGeminiLive |
| G-005 | Real-time transcript display | ✅ | Bubble updates on every turn |
| G-006 | Animated avatar (speaking/idle/listening) | ✅ | AvatarFrame + aiState |
| G-007 | Dynamic content zone (menu cards, spa) | ✅ | DynamicContentZone component |
| G-008 | Contextual suggestion chips | ✅ | getChips() based on content type |
| G-009 | Hotel branding (name, logo, colours) | ✅ | useHotelConfig fetches from Firestore |
| G-010 | Custom AI persona name | ✅ | config.avatarName shown in UI + system prompt |
| G-011 | Room-aware JWT security | ✅ | verify_room_token(), room_id NEVER from args |
| G-012 | QR code token entry | ✅ | ?token= URL param |
| G-013 | Light / Dark mode toggle | ✅ | CSS vars, localStorage persistence |
| G-014 | TTFB latency badge | ✅ | Colour-coded badge + 5-turn log panel |

### Food & Beverage
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| G-015 | Food ordering via voice | ✅ | place_order tool → Firestore + POS |
| G-016 | Multi-item order in one sentence | ✅ | Multi-intent splitting in system prompt |
| G-017 | Dietary preference capture on order | ✅ | _extract_dietary_flags() on place_order |
| G-018 | Live menu browsing | ✅ | get_menu reads Firestore subcollection |
| G-019 | Item availability awareness | ✅ | available flag filtered in get_menu |
| G-020 | Live order status tracker | ❌ | No track_order tool; no real-time status UI in guest PWA |
| G-021 | Order cancellation | ❌ | No cancel_order tool in guest agent |
| G-022 | Upsell suggestions (desserts, drinks) | ⚠️ | System prompt instructs Mira to upsell; no structured upsell tool |

### Concierge Services
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| G-023 | Spa booking | ✅ | book_spa tool with conflict detection |
| G-024 | Spa availability query | ✅ | get_spa_availability reads live Firestore bookings |
| G-025 | Housekeeping requests | ✅ | raise_housekeeping_ticket (type: housekeeping) |
| G-026 | Maintenance requests | ✅ | raise_housekeeping_ticket (type: maintenance) |
| G-027 | Amenity requests | ✅ | raise_housekeeping_ticket (type: amenity_request) |
| G-028 | Hotel info queries (WiFi, pool, etc.) | ✅ | get_hotel_info + services compendium injected |
| G-029 | Request checkout / late checkout | ✅ | request_checkout tool |
| G-030 | DND mode (Do Not Disturb) | ❌ | No DND toggle tool; no DND state in guest agent |
| G-031 | Custom welcome message | ⚠️ | Config field exists; {guest_name}/{occasion} substitution not wired |
| G-032 | Special occasion personalisation | ⚠️ | Occasion field in room config exists; Mira doesn't read it at session start |

### Emergency & Safety (P1 Core)
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| G-069 | Emergency escalation — medical | ❌ | No emergency_escalation tool in guest agent |
| G-070 | Emergency escalation — safety | ❌ | Same — no tool |
| G-071 | Emergency escalation — security | ❌ | Same — no tool |

### Post-Service
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| G-055 | Post-service feedback / rating prompt | ❌ | Not implemented anywhere |

### P2 / P3 (selected)
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| G-038 | DND mode (P1) | ❌ | See G-030 above |
| G-040 | Activity / excursion discovery | ⚠️ | Covered by get_hotel_info if admin adds to compendium |
| G-048 | Transport booking | ❌ | No transport tool |
| G-050 | Bill review | ❌ | No bill_review tool |

---

## 2. STAFF APP (S-001 to S-037)

### Authentication
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-001 | Firebase Auth login | ✅ | Login.jsx with signInWithEmailAndPassword |
| S-002 | Department role routing | ⚠️ | Auth exists; routing to dept-specific views not implemented |
| S-003 | Session persistence | ✅ | Firebase auth persistence |
| S-004 | Demo login button | ✅ | "⚡ Demo Login" button with staff@demo-hotel.com |

### Ticket Dashboard
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-005 | Live ticket feed (real-time) | ✅ | TicketFeed.jsx with onSnapshot |
| S-006 | SLA countdown timers | ⚠️ | SLA breach banner at 15 min; no per-card countdown timer |
| S-007 | Priority indicators | ✅ | HIGH/MEDIUM/LOW badges, colour-coded |
| S-008 | Room number & request detail card | ✅ | TicketCard shows room, type, description, age |
| S-009 | Duty Manager all-dept view | ❌ | P2 — single dept view only |

### Ticket Workflow
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-010 | Accept ticket | ✅ | TicketDetail → status: in_progress |
| S-011 | Mark in progress | ✅ | Same updateDoc |
| S-012 | Mark completed | ✅ | resolve() → status: closed |
| S-013 | Escalate to manager | ✅ | escalate() → status: escalated, priority: high |
| S-014 | Ticket notes thread | ❌ | P2 — not built |
| S-015 | Ticket history timeline | ❌ | P2 — not built |

### Kitchen / KOT View
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-016 | Dedicated KOT layout | ✅ | KDS app — kitchen-optimized grid |
| S-017 | Allergen & dietary flags on KOT | ✅ | DietaryBadges component in KDS |
| S-018 | Item 86 toggle | ⚠️ | Menu toggle exists in Admin; KDS doesn't have its own 86 toggle UI |
| S-019 | Order grouping | ✅ | Orders grouped by ID in KDS |

### Housekeeping View (P1)
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-020 | Room-wise request list | ❌ | No housekeeping screen in Staff App |
| S-021 | DND room indicator | ❌ | No housekeeping screen |
| S-022 | Room status update | ❌ | No housekeeping screen; no way for staff to mark room clean |

### Maintenance View (P1)
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-024 | Issue description & urgency | ✅ | Shown via TicketDetail (maintenance tickets) |
| S-025 | Room location detail | ✅ | TicketDetail shows room_number |

### Notifications (P1)
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-030 | New ticket push alert (FCM) | ❌ | Firebase Cloud Messaging not wired |
| S-031 | SLA warning alert | ❌ | FCM not wired |
| S-032 | Emergency alert (distinct alarm) | ❌ | FCM not wired; no alarm sound |

---

## 3. ADMIN WEB (A-001 to A-090)

### SaaS Onboarding
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-001 | Property onboarding wizard | ❌ | No guided wizard; Settings page exists but it's flat |
| A-002 | Property profile setup | ✅ | Settings.jsx — hotel name, logo, colours, theme |
| A-003 | Property type selection | ❌ | Not in Settings |

### White-Label & Branding
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-006 | Custom AI persona name | ✅ | avatarName field in Settings |
| A-007 | Voice persona & tone | ❌ | Not in Settings |
| A-008 | Custom welcome message | ⚠️ | Field editable but {guest_name}/{occasion} substitution not wired in guest PWA |
| A-009 | Dynamic branding injection | ✅ | Guest PWA fetches hotel config from Firestore at load |

### Department Configuration
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-010 | Department enable/disable | ❌ | Not in Settings |
| A-012 | Operating hours per department | ⚠️ | Per-service hours in compendium (pool hours etc.) but not per-department toggle |
| A-013 | SLA configuration per request type | ❌ | Hardcoded at 15 min in TicketFeed |

### Guest Management
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-015 | New guest check-in form | ⚠️ | QR generator exists in Dashboard; no form for name/dietary/occasion/stay dates |
| A-016 | Guest check-out | ❌ | No explicit checkout action in Admin UI |
| A-017 | QR code generation | ✅ | Dashboard → select room → QR image via qrserver.com API |
| A-018 | QR regeneration | ❌ | P2 — not built |
| A-020 | Dietary & preference notes per guest | ❌ | No guest profile form |
| A-021 | Special occasion tagging | ❌ | No guest profile form |

### Room Management
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-026 | Room status board | ✅ | Dashboard → colour-coded room grid |
| A-027 | DND per room visibility | ❌ | Room grid doesn't show DND |
| A-028 | Room grid overview | ✅ | Occupied/Available/Checkout colour codes |

### Menu Management
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-029 | Add/edit/delete menu items | ✅ | Menu.jsx full CRUD |
| A-030 | Dietary tag per item | ✅ | Multi-select dietary badges per item |
| A-031 | Item 86 toggle (admin) | ✅ | available toggle — instant Firestore write |
| A-032 | Menu categories | ✅ | starters/mains/desserts/beverages/breads |

### Staff Management
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-039 | Create staff accounts | ❌ | No Staff Management page; seed script creates demo users |
| A-040 | Edit & deactivate accounts | ❌ | No Staff Management page |

### Live Operations
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-044 | Property-wide live dashboard | ✅ | Occupancy %, open tickets, active orders, revenue |
| A-045 | All-ticket filterable view | ✅ | Tickets.jsx — filter by status/priority/type/search |
| A-046 | Overdue ticket escalation alerts | ❌ | No auto-notification; breach is visible in Tickets but no banner/push |
| A-047 | Ticket reassignment | ⚠️ | setAssigned() in Tickets.jsx exists but UI for it is minimal |
| A-049 | Emergency alert banner | ❌ | No persistent emergency banner at top of Admin Dashboard |

### Analytics
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-057 | Orders by hour | ❌ | No Analytics page at all |
| A-058 | Most requested items | ❌ | No Analytics page |
| A-059 | Avg resolution time by dept | ❌ | No Analytics page |
| A-064 | Night audit / end-of-day report | ❌ | No Analytics page |

### Mobile Admin
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-066 | Responsive mobile layout | ⚠️ | CSS is responsive but not fully mobile-optimised |
| A-067 | SLA breach push (mobile admin) | ❌ | No FCM integration |
| A-068 | Escalation push (mobile admin) | ❌ | No FCM integration |
| A-069 | Emergency push (mobile admin) | ❌ | No FCM integration |

### Resort Compendium
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-054 | Compendium editor | ✅ | Settings.jsx — 10 service templates + custom services |
| A-056 | Real-time compendium update | ✅ | Firestore write → Gemini system prompt reads on next session |

### Admin AI Assistant
| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| A-075 | AURA Command text panel | ✅ | Always-visible right panel |
| A-076 | Natural language property queries | ✅ | 8 tools in admin_voice.py + Gemini |
| A-077 | Voice command mode | ✅ | PTT mode in AuraCommand.jsx via /ws/admin-voice |
| A-078 | One-sentence check-in command | ⚠️ | No check_in_guest tool in admin agent; create_guest_session not implemented |
| A-079 | Natural language menu updates | ✅ | update_menu_item tool |
| A-080 | Natural language ticket management | ✅ | get_tickets, update_ticket tools |
| A-081 | Natural language staff broadcast | ⚠️ | send_staff_alert writes to Firestore; no FCM dispatch |
| A-082 | Proactive morning briefing | ⚠️ | generate_report tool exists; not auto-triggered at a schedule |
| A-083 | Shift handover auto-briefing | ❌ | Not implemented |
| A-084 | Smart escalation with guest context | ❌ | Not implemented |
| A-085 | Natural language analytics queries | ⚠️ | get_analytics reads live Firestore snapshot; limited depth |
| A-087 | Context-aware checkout assistance | ⚠️ | Partial — no check-out tool in admin agent yet |
| A-088 | Guest profile update via AI | ❌ | No update_guest_profile tool |
| A-089 | Conversational report generation | ⚠️ | generate_report tool, text only; no PDF export |

---

## 4. KDS — Kitchen Display System

| ID | Feature | Status | Notes |
|----|---------|--------|-------|
| S-016 | Dedicated KOT layout | ✅ | Full kitchen card grid |
| S-017 | Allergen & dietary flags | ✅ | DietaryBadges component — 8 dietary types |
| S-018 | Item 86 toggle (from kitchen) | ❌ | Only Admin can 86 items; KDS has no toggle UI |
| S-019 | Order grouping | ✅ | All items per order on one card |
| — | Gemini Live Voice (Chef AI) | ✅ | /ws/kds-voice — isolated Chef agent |
| — | Per-item modifiers display | ✅ | modifier notes shown below item name |
| — | WSS / HTTP backend split | ✅ | VITE_BACKEND_WS_URL separate from VITE_BACKEND_URL |

---

## 5. Backend / Infrastructure

| Feature | Status | Notes |
|---------|--------|-------|
| Multi-agent isolation (guest/admin/kitchen) | ✅ | 3 isolated AgentDefinition classes in agents/ layer |
| Room JWT security (PyJWT HS256) | ✅ | verify_room_token(), room_id never from tool args |
| Turn epoch / stale tool drop | ✅ | session_state["turn_epoch"], barge-in protection |
| Non-blocking POS dispatch | ✅ | asyncio.create_task(_dispatch_pos()) |
| POS adapter factory (5 adapters) | ✅ | Mock, Petpooja, Square, Simphony, Posist |
| Hotel services compendium injection | ✅ | _build_services_info() → Gemini system prompt |
| Spa double-booking prevention | ✅ | Conflict check before book_spa writes |
| t0–t3 latency telemetry | ✅ | TTFB logged per turn, latency_ack message |
| Firestore security rules | ✅ | All collections covered incl. security_log, spa_bookings |
| Firebase Auth demo users (seed) | ✅ | staff / admin / kitchen accounts seeded |
| Cloud Run Dockerfile | ✅ | deploy.sh → gcloud builds submit |
| Firebase Hosting (4 targets) | ✅ | guest / admin / staff / kds |
| .firebaserc auto-patch in deploy.sh | ✅ | sed patch for YOUR_FIREBASE_PROJECT_ID |
| FCM push notifications | ❌ | Not wired anywhere — no firebase-admin messaging calls |
| Guest profile / check-in backend API | ❌ | No POST /guests or check-in endpoint |
| Analytics aggregation API | ❌ | No analytics endpoint; get_analytics is stub |
| DND state management | ❌ | No DND field on room, no tool |
| Emergency escalation routing | ❌ | No emergency tool or alert pipeline |

---

## Summary Scorecard

| App | P1 Built | P1 Partial | P1 Missing | P2 Built | P2 Missing |
|-----|----------|-----------|-----------|---------|-----------|
| Guest PWA | ~24 | 3 | 4 (DND, emergency ×3, order cancel, live tracker) | 3 | 7 |
| Staff App | 9 | 2 | 7 (housekeeping view, FCM ×3, 86 from kitchen) | 0 | 8 |
| Admin Web | 14 | 6 | 11 (check-in, staff mgmt, dept config, analytics, FCM) | 4 | 15 |
| KDS | 5 | 0 | 1 (86 from kitchen) | — | — |

---

## Critical P1 Gaps (Judges will likely test these)

1. **Emergency escalation** (G-069–G-071) — if a judge says "help, I need a doctor", Mira has no tool and will likely just talk. Need an `emergency_escalation` tool that fires a P0 ticket.

2. **DND mode** (G-038, A-027, S-021) — no DND toggle in Guest PWA, no DND shown in Admin or Staff. Core hospitality feature.

3. **Live order tracker** (G-020) — guest can't see their order status after placing. Big UX gap.

4. **Housekeeping view in Staff App** (S-020–S-022) — staff have no screen to manage room cleaning status. Admin room grid shows status but staff can't update it.

5. **Guest check-in form in Admin** (A-015, A-020, A-021) — QR generation exists but no form to record guest name, dietary, occasion. This breaks the "personalised AI" story.

6. **FCM push notifications** (S-030–S-032, A-067–A-069) — zero push infrastructure. Staff and admin won't get alerted when tickets arrive or SLA breaches.

7. **Analytics page** (A-057–A-065) — no analytics view at all. Admin has no insights.

8. **Staff Management page** (A-039–A-040) — admin can't create or manage staff accounts via UI; must use seed script.

---

## Quick Wins to Fix Before Demo (< 2 hours each)

| Fix | Impact | Effort |
|-----|--------|--------|
| Add `emergency_escalation` tool to guest agent | High — judges always test emergencies | 30 min |
| Add `set_dnd` tool to guest agent + DND state on room doc | High | 45 min |
| Add guest check-in form to Admin Dashboard | High — personalisation story | 1 hr |
| Add housekeeping screen to Staff App | Medium | 1 hr |
| Add 86 toggle button to KDS | Medium | 30 min |
| Add basic Analytics page (order counts, SLA %) | Medium | 1.5 hr |
| Wire FCM for new ticket alerts | Medium | 1.5 hr |

---

*Audit based on direct codebase inspection of `E:\AURA-V2` as of 2026-12-04.*
