/**
 * ChatWidget — Inline rich widgets injected into the Mira chat stream.
 * Each widget type maps to a premium UI card rendered directly in the chat.
 *
 * Types:
 *   menu           → scrollable menu item cards with veg/non-veg badge + price
 *   order_confirmed → order receipt with item list + ETA + assigned staff
 *   spa_slots       → tappable time-slot pills for spa booking
 *   spa_confirmed   → spa booking confirmation card
 *   ticket_created  → service request card with priority + SLA + assigned staff
 *   info_card       → hotel info card (WiFi, pool, gym etc.)
 *   tracking        → live order status tracker
 */
import React from 'react'
import s from './ChatWidget.module.css'

/* ── Shared tiny icon helper ─────────────────────────── */
const Ic = ({ d, size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
)

export default function ChatWidget({ content }) {
  if (!content?.type) return null
  const { type } = content

  if (type === 'menu')           return <MenuWidget      items={content.items}    currency={content.currency} />
  if (type === 'order_confirmed') return <OrderWidget     order={content.order} />
  if (type === 'spa_slots')      return <SpaSlots        slots={content.slots}    date={content.date} />
  if (type === 'spa_confirmed')  return <SpaConfirmed    booking={content.booking} />
  if (type === 'ticket_created') return <TicketWidget    ticket={content.ticket} />
  if (type === 'info_card')      return <InfoWidget      topic={content.topic}    info={content.info} />
  if (type === 'tracking')       return <TrackingWidget  status={content.status}  eta={content.eta} />
  if (type === 'bill_preview')   return <BillPreviewWidget bill={content.bill} />
  return null
}

/* ══════════════════════════════════════════════════════
   MENU WIDGET
   ══════════════════════════════════════════════════════ */
function MenuWidget({ items = [], currency = 'INR' }) {
  const symbol = currency === 'INR' ? '₹' : currency
  return (
    <div className={s.widget}>
      <div className={s.widgetHeader}>
        <Ic d={<><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></>} />
        <span className={s.widgetTitle}>From our menu</span>
      </div>
      <div className={s.menuList}>
        {items.map((item, i) => {
          const isVeg = item.is_veg || item.veg || item.dietary_type === 'veg'
          const isAvail = item.is_available !== false
          return (
            <div key={item.id || i} className={`${s.menuItem} ${!isAvail ? s.menuUnavail : ''}`}>
              <div className={`${s.vegDot} ${isVeg ? s.vegDotVeg : s.vegDotNonVeg}`} />
              <div className={s.menuItemInfo}>
                <div className={s.menuItemName}>{item.name}</div>
                {item.description && (
                  <div className={s.menuItemDesc}>{item.description}</div>
                )}
                {!isAvail && <div className={s.unavailBadge}>Unavailable</div>}
              </div>
              <div className={s.menuItemPrice}>
                {symbol}{item.price}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   ORDER CONFIRMED WIDGET
   ══════════════════════════════════════════════════════ */
function OrderWidget({ order = {} }) {
  const items = order.items || []
  const total = order.total ?? items.reduce((s, i) => s + (i.price || 0) * (i.quantity || 1), 0)
  const flags = order.dietary_flags || []

  return (
    <div className={`${s.widget} ${s.widgetSuccess}`}>
      <div className={s.orderHeader}>
        <div className={s.orderCheck}>
          <Ic size={18} d={<polyline points="20 6 9 17 4 12"/>} />
        </div>
        <div>
          <div className={s.orderTitle}>Order Placed!</div>
          <div className={s.orderSub}>#{order.id} · arriving in ~{order.eta || 25} mins</div>
        </div>
      </div>
      {flags.length > 0 && (
        <div className={s.flagsRow}>
          {flags.map(f => <span key={f} className={s.dietFlag}>{f}</span>)}
        </div>
      )}
      <div className={s.orderItems}>
        {items.map((item, i) => (
          <div key={i} className={s.orderItem}>
            <span className={s.orderItemName}>{item.name}</span>
            <span className={s.orderItemQty}>×{item.quantity || 1}</span>
            <span className={s.orderItemPrice}>₹{(item.price || 0) * (item.quantity || 1)}</span>
          </div>
        ))}
      </div>
      <div className={s.orderTotal}>
        <span>Total</span>
        <span className={s.orderTotalAmt}>₹{total}</span>
      </div>
      {order.assigned && (
        <div className={s.assignedBadge}>
          <Ic d={<><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></>} />
          {order.assigned} is handling your order
        </div>
      )}
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   SPA SLOTS WIDGET
   ══════════════════════════════════════════════════════ */
function SpaSlots({ slots = [], date }) {
  return (
    <div className={s.widget}>
      <div className={s.widgetHeader}>
        <Ic d={<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>} />
        <span className={s.widgetTitle}>Available slots · {date || 'Today'}</span>
      </div>
      <div className={s.spaSlots}>
        {slots.map((slot, i) => (
          <div
            key={i}
            className={`${s.spaSlot} ${slot.status === 'booked' ? s.spaBooked : s.spaAvail}`}
          >
            {slot.time}
            {slot.status === 'booked' && <span className={s.bookedX}>✕</span>}
          </div>
        ))}
      </div>
      <div className={s.spaHint}>Tell Mira which slot you'd like to book</div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   SPA CONFIRMED WIDGET
   ══════════════════════════════════════════════════════ */
function SpaConfirmed({ booking = {} }) {
  return (
    <div className={`${s.widget} ${s.widgetSuccess}`}>
      <div className={s.orderHeader}>
        <div className={s.orderCheck}>
          <Ic size={18} d={<polyline points="20 6 9 17 4 12"/>} />
        </div>
        <div>
          <div className={s.orderTitle}>Spa Booked!</div>
          <div className={s.orderSub}>{booking.treatment}</div>
        </div>
      </div>
      <div className={s.spaConfirmDetail}>
        <span className={s.spaConfirmRow}>
          <Ic d={<><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>} />
          {booking.date}
        </span>
        <span className={s.spaConfirmRow}>
          <Ic d={<><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>} />
          {booking.time}
        </span>
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   TICKET CREATED WIDGET
   ══════════════════════════════════════════════════════ */
const TICKET_ICON = {
  housekeeping:    <><path d="M12 2L4 7v13a1 1 0 001 1h14a1 1 0 001-1V7l-8-5z"/><path d="M9 22V12h6v10"/></>,
  maintenance:     <><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></>,
  amenity_request: <><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></>,
  complaint:       <><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></>,
}
const PRIO_COLOR = { high: '#E06050', medium: '#C9956C', low: '#7C3AED', critical: '#EF4444' }

function TicketWidget({ ticket = {} }) {
  const icon = TICKET_ICON[ticket.issue_type] || <><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></>
  const pColor = PRIO_COLOR[ticket.priority] || '#C9956C'

  return (
    <div className={s.widget}>
      <div className={s.widgetHeader}>
        <Ic d={icon} />
        <span className={s.widgetTitle} style={{ textTransform: 'capitalize' }}>
          {(ticket.issue_type || 'Request').replace('_', ' ')} raised
        </span>
        <span className={s.prioBadge} style={{ background: pColor + '18', color: pColor }}>
          {ticket.priority}
        </span>
      </div>
      <div className={s.ticketDesc}>{ticket.description}</div>
      <div className={s.ticketMeta}>
        <span className={s.ticketSla}>
          <Ic d={<><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>} />
          ~{ticket.sla_minutes} min ETA
        </span>
        {ticket.assigned_to && (
          <span className={s.ticketAssigned}>
            <Ic d={<><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></>} />
            {ticket.assigned_to}
          </span>
        )}
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   INFO CARD WIDGET
   ══════════════════════════════════════════════════════ */
const INFO_ICONS = {
  wifi:        <><rect x="5" y="12" width="14" height="10" rx="2"/><path d="M2 8.5C5 5.5 9 4 12 4s7 1.5 10 4.5"/><path d="M5 12.5C6.5 10 9 9 12 9s5.5 1 7 3.5"/></>,
  pool:        <><path d="M2 12h20M2 20h20M7 12V4a3 3 0 016 0v8M15 12V7a3 3 0 016 0v5"/></>,
  gym:         <><path d="M6 5v14M18 5v14M6 12h12M2 10h4M18 10h4M2 14h4M18 14h4"/></>,
  restaurant:  <><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></>,
  spa:         <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
  checkout:    <><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/></>,
  parking:     <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 17V7h4a3 3 0 010 6H9"/></>,
}
const WIFI_RE = /password[:\s]+(\S+)/i

function InfoWidget({ topic, info }) {
  const iconKey = (topic || '').toLowerCase().replace(/\s+/g, '_')
  const iconPaths = INFO_ICONS[iconKey] || INFO_ICONS.restaurant

  // Extract WiFi password for copy button
  const wifiMatch = topic?.toLowerCase().includes('wifi') && WIFI_RE.exec(info || '')
  const wifiPass = wifiMatch ? wifiMatch[1] : null

  return (
    <div className={s.widget}>
      <div className={s.widgetHeader}>
        <Ic d={iconPaths} />
        <span className={s.widgetTitle} style={{ textTransform: 'capitalize' }}>{topic || 'Hotel Info'}</span>
      </div>
      <div className={s.infoText}>{info}</div>
      {wifiPass && (
        <button className={s.copyBtn} onClick={() => navigator.clipboard?.writeText(wifiPass)}>
          <Ic d={<><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></>} />
          Copy Password: {wifiPass}
        </button>
      )}
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   TRACKING WIDGET
   ══════════════════════════════════════════════════════ */
const TRACK_STEPS = ['Received', 'Preparing', 'On the way', 'Delivered']
const STATUS_IDX = { received: 0, preparing: 1, on_the_way: 2, delivering: 2, delivered: 3 }

function TrackingWidget({ status, eta }) {
  const idx = typeof status === 'number' ? status : (STATUS_IDX[status] ?? 0)
  return (
    <div className={s.widget}>
      <div className={s.widgetHeader}>
        <Ic d={<><rect x="1" y="8" width="22" height="12" rx="2"/><path d="M5 8V6a2 2 0 012-2h10a2 2 0 012 2v2"/><circle cx="8.5" cy="14.5" r="1.5"/><circle cx="15.5" cy="14.5" r="1.5"/></>} />
        <span className={s.widgetTitle}>Order tracking</span>
        {eta && <span className={s.etaBadge}>~{eta} min</span>}
      </div>
      <div className={s.tracker}>
        {TRACK_STEPS.map((step, i) => (
          <div key={i} className={s.trackStep}>
            <div className={`${s.trackDot} ${i <= idx ? s.trackDone : ''}`} />
            {i < TRACK_STEPS.length - 1 && (
              <div className={`${s.trackLine} ${i < idx ? s.trackDone : ''}`} />
            )}
            <div className={`${s.trackLabel} ${i === idx ? s.trackCurrent : ''}`}>{step}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════
   BILL PREVIEW WIDGET
   ══════════════════════════════════════════════════════ */
function BillPreviewWidget({ bill }) {
  if (!bill) return null
  const { room, items = [], total = 0 } = bill
  const grouped = items.reduce((acc, it) => {
    const cat = it.category || 'Other'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(it)
    return acc
  }, {})

  return (
    <div className={s.widget}>
      <div className={s.widgetHeader}>
        <Ic d={<><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></>} />
        <span className={s.widgetTitle}>Bill Preview — Room {room}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '4px 0' }}>
        {Object.entries(grouped).map(([cat, catItems]) => (
          <div key={cat} style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4, paddingLeft: 2 }}>
              {cat}
            </div>
            {catItems.map((it, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '3px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ color: 'var(--text-dim)', flex: 1 }}>{it.name}</span>
                <span style={{ color: 'var(--text)', fontWeight: 600, marginLeft: 12 }}>₹{Math.round(it.amount)}</span>
              </div>
            ))}
          </div>
        ))}
        {items.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: 12, padding: '12px 0' }}>
            No charges yet — enjoy your stay!
          </div>
        )}
      </div>
      {items.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>Total so far</span>
          <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary)' }}>₹{Math.round(total)}</span>
        </div>
      )}
      <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 6, textAlign: 'center', opacity: .6 }}>
        Final bill at checkout · GST applicable
      </div>
    </div>
  )
}
