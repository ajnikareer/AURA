import React, { useEffect, useState } from 'react'

const API_BASE = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8000'

/* ── SVG Icons ──────────────────────────────────────── */
const UtensilsIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>
  </svg>
)
const BellIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/>
  </svg>
)
const WrenchIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/>
  </svg>
)
const SpaIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
)
const AlertIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
)
const SparkleIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3z"/>
  </svg>
)
const ClipboardIcon = ({ size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
    <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/>
  </svg>
)
const InboxIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"/>
  </svg>
)
const FireIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22c4-2 8-6 8-12 0-2-1-3-2-4l-3 2c-1-2-2-4-3-5-1 1-2 3-3 5l-3-2c-1 1-2 2-2 4 0 6 4 10 8 12z"/>
  </svg>
)
const PackageIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16.5 9.4l-9-5.19"/><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
  </svg>
)
const TruckIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
)

// STATUS_STEPS for orders
const ORDER_STEPS = ['received','preparing','ready','delivered']
const STEP_ICON   = { received: InboxIcon, preparing: FireIcon, ready: PackageIcon, delivered: TruckIcon }

const TYPE_ICONS = {
  housekeeping: BellIcon,
  maintenance: WrenchIcon,
  room_dining: UtensilsIcon,
  amenity_request: SparkleIcon,
  spa: SpaIcon,
  emergency: AlertIcon,
}
const TYPE_LABELS = {
  housekeeping: 'Housekeeping',
  maintenance: 'Maintenance',
  room_dining: 'Room Dining',
  amenity_request: 'Amenity',
  spa: 'Spa Booking',
  emergency: 'Emergency',
}

export default function RequestsScreen({ hotelId, sessionId, roomToken }) {
  const [orders,  setOrders]  = useState([])
  const [tickets, setTickets] = useState([])

  useEffect(() => {
    if (!hotelId || !roomToken) return
    let cancelled = false
    const fetchRequests = async () => {
      try {
        const params = new URLSearchParams({ hotel_id: hotelId, token: roomToken })
        if (sessionId) params.set('session_id', sessionId)
        const res = await fetch(`${API_BASE}/api/guest/requests?${params}`)
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled) {
          setOrders(data.orders || [])
          setTickets(data.tickets || [])
        }
      } catch {}
    }
    fetchRequests()
    const iv = setInterval(fetchRequests, 5000)
    return () => { cancelled = true; clearInterval(iv) }
  }, [hotelId, sessionId, roomToken])

  const orderIds = new Set(orders.map(o => o.id))
  const all = [
    ...orders.map(o  => ({ ...o, _kind:'order'  })),
    ...tickets.filter(t => !t.order_id || !orderIds.has(t.order_id)).map(t => ({ ...t, _kind:'ticket' })),
  ].sort((a,b) => (b.created_at?.seconds||0) - (a.created_at?.seconds||0))

  function elapsedMin(ts) {
    if (!ts?.seconds) return null
    return Math.round((Date.now()/1000 - ts.seconds) / 60)
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {/* Header */}
      <div style={{ background:'rgba(255,255,255,0.72)', backdropFilter:'blur(8px)', borderBottom:'1px solid var(--border)', padding:'44px 18px 14px', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div>
          <div style={{ fontSize:16, fontWeight:800, color:'var(--text)' }}>My Requests</div>
          <div style={{ fontSize:10, color:'var(--dim)', marginTop:2 }}>
            {all.length === 0 ? 'Nothing yet' : `${all.filter(x => x.status !== 'delivered' && x.status !== 'resolved').length} active`}
          </div>
        </div>
      </div>

      {/* List */}
      {all.length === 0 ? (
        <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:10, paddingBottom:80 }}>
          <ClipboardIcon />
          <div style={{ fontSize:12, fontWeight:600, color:'var(--dim)' }}>No requests yet</div>
          <div style={{ fontSize:10, color:'var(--dim)', opacity:.7, textAlign:'center' }}>Ask Mira to place an order<br/>or request a service</div>
        </div>
      ) : (
        <div style={{ flex:1, overflowY:'auto', padding:12, display:'flex', flexDirection:'column', gap:10, paddingBottom:90 }}>
          {all.map(item => item._kind === 'order'
            ? <OrderCard key={item.id} order={item} elapsedMin={elapsedMin} />
            : <TicketCard key={item.id} ticket={item} elapsedMin={elapsedMin} />
          )}
        </div>
      )}
    </div>
  )
}

function OrderCard({ order, elapsedMin }) {
  const stepIdx = ORDER_STEPS.indexOf(order.status)
  const done    = order.status === 'delivered'
  const mins    = elapsedMin(order.created_at)
  const StepIconComp = STEP_ICON[order.status] || InboxIcon
  return (
    <div style={{ background:'rgba(255,255,255,0.72)', borderRadius:14, padding:14, border:'1px solid rgba(255,255,255,0.88)', backdropFilter:'blur(8px)', boxShadow:'0 2px 8px rgba(124,58,237,.04)', opacity: done ? .6 : 1 }}>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:10 }}>
        <div>
          <div style={{ fontSize:11, fontWeight:700, color:'var(--dim)', textTransform:'uppercase', letterSpacing:'.06em', display:'flex', alignItems:'center', gap:4 }}>
            <UtensilsIcon size={12} /> Room Dining
          </div>
          <div style={{ fontSize:12, fontWeight:600, color:'var(--text)', marginTop:2 }}>
            {order.items?.map(i => `${i.name || 'Item'} x${i.qty||i.quantity||1}`).join(' / ') || 'Order'}
          </div>
        </div>
        {mins !== null && <div style={{ fontSize:10, color:'var(--dim)' }}>{mins}m ago</div>}
      </div>
      {/* Step progress */}
      <div style={{ display:'flex', alignItems:'center', gap:3, marginBottom:8 }}>
        {ORDER_STEPS.map((s,i) => (
          <div key={s} style={{ flex:1, height:3, borderRadius:2, background: i <= stepIdx ? 'var(--primary)' : 'var(--border)', opacity: i === stepIdx ? 1 : i < stepIdx ? .6 : .3 }} />
        ))}
      </div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div style={{ fontSize:11, fontWeight:700, color: done ? 'var(--dim)' : 'var(--primary)', display:'flex', alignItems:'center', gap:4 }}>
          <StepIconComp size={12} /> {order.status?.charAt(0).toUpperCase() + order.status?.slice(1)}
        </div>
        {order.eta_minutes && !done && (
          <div style={{ fontSize:10, color:'var(--dim)' }}>~{order.eta_minutes} min</div>
        )}
      </div>
    </div>
  )
}

function TicketCard({ ticket, elapsedMin }) {
  const done  = ticket.status === 'resolved'
  const mins  = elapsedMin(ticket.created_at)
  const issueType = ticket.issue_type || ticket.type
  const TypeIcon = TYPE_ICONS[issueType] || SparkleIcon
  const typeLabel = TYPE_LABELS[issueType] || 'Request'
  const STATUS_COLOR = { open:'var(--primary)', in_progress:'#F59E0B', resolved:'var(--dim)' }
  return (
    <div style={{ background:'rgba(255,255,255,0.72)', borderRadius:14, padding:14, border:'1px solid rgba(255,255,255,0.88)', backdropFilter:'blur(8px)', boxShadow:'0 2px 8px rgba(124,58,237,.04)', opacity: done ? .6 : 1 }}>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:6 }}>
        <div style={{ fontSize:11, fontWeight:700, color:'var(--dim)', display:'flex', alignItems:'center', gap:4 }}>
          <TypeIcon size={12} /> {typeLabel}
        </div>
        <div style={{ background: done ? 'rgba(100,116,139,.1)' : 'rgba(124,58,237,.1)', color: STATUS_COLOR[ticket.status] || 'var(--primary)', borderRadius:20, padding:'2px 10px', fontSize:9, fontWeight:700 }}>
          {ticket.status === 'in_progress' ? 'In Progress' : ticket.status?.charAt(0).toUpperCase() + ticket.status?.slice(1)}
        </div>
      </div>
      <div style={{ fontSize:12, color:'var(--text)', marginBottom:4 }}>{ticket.description}</div>
      {mins !== null && <div style={{ fontSize:10, color:'var(--dim)' }}>Raised {mins}m ago</div>}
    </div>
  )
}
