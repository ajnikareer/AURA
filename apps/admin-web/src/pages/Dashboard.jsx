import React, { useState } from 'react'
import { useTickets, useRooms, useOrders } from '../hooks/useRealtime'
import s from './Dashboard.module.css'

const HOTEL_ID   = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const GUEST_BASE = import.meta.env.VITE_GUEST_PWA_URL || 'https://guest.aura-hotel.app'

/** Inline SVG QR code generator — no external library needed for demo */
function generateQRUrl(hotelId, room) {
  return `${GUEST_BASE}?hotel=${encodeURIComponent(hotelId)}&room=${encodeURIComponent(room)}`
}

export default function Dashboard() {
  const tickets = useTickets(HOTEL_ID, 'open')
  const rooms   = useRooms(HOTEL_ID)
  const orders  = useOrders(HOTEL_ID)

  const occupied  = rooms.filter(r => r.status === 'occupied').length
  const occupancy = rooms.length ? Math.round((occupied / rooms.length) * 100) : 0
  const highPrio  = tickets.filter(t => t.priority === 'high').length
  const activeOrders = orders.filter(o => o.status !== 'delivered').length

  return (
    <div className={s.page}>
      <div className={s.pageHeader}>
        <h1>Dashboard</h1>
        <div className={s.liveTag}>⬤ Live</div>
      </div>

      {/* ── Stats row ── */}
      <div className={s.statsRow}>
        <StatCard label="Occupancy" value={`${occupancy}%`} sub={`${occupied} / ${rooms.length} rooms`} color="teal" />
        <StatCard label="Open Tickets" value={tickets.length} sub={highPrio > 0 ? `${highPrio} high priority` : 'All normal'} color={highPrio > 0 ? 'gold' : 'teal'} />
        <StatCard label="Active Orders" value={activeOrders} sub="Room dining in progress" color="teal" />
        <StatCard label="Today Revenue" value="₹ 84,200" sub="+12% vs yesterday" color="teal" />
      </div>

      <div className={s.mainGrid}>
        {/* ── Room Grid ── */}
        <div className={s.card}>
          <div className={s.cardHeader}><h2>Room Status</h2><span className={s.count}>{rooms.length} rooms</span></div>
          <div className={s.roomGrid}>
            {rooms.map(r => (
              <div key={r.id} className={`${s.roomCell} ${s['room_'+r.status]}`} title={r.guest_name || r.status}>
                <div className={s.roomNum}>{r.id}</div>
                <div className={s.roomType}>{r.type?.[0]?.toUpperCase()}</div>
              </div>
            ))}
            {rooms.length === 0 && <div className={s.empty}>No rooms loaded yet</div>}
          </div>
          <div className={s.roomLegend}>
            <span className={s.legendItem}><span className={`${s.legendDot} ${s.ldOcc}`}/>Occupied</span>
            <span className={s.legendItem}><span className={`${s.legendDot} ${s.ldAvail}`}/>Available</span>
            <span className={s.legendItem}><span className={`${s.legendDot} ${s.ldCheck}`}/>Checkout</span>
          </div>
        </div>

        {/* ── Live Tickets ── */}
        <div className={s.card}>
          <div className={s.cardHeader}><h2>Live Tickets</h2><span className={s.count}>{tickets.length} open</span></div>
          <div className={s.ticketList}>
            {tickets.slice(0, 8).map(t => (
              <TicketRow key={t.id} ticket={t} />
            ))}
            {tickets.length === 0 && <div className={s.empty}>No open tickets 🎉</div>}
          </div>
        </div>
      </div>

      {/* ── Active Orders ── */}
      {orders.length > 0 && (
        <div className={s.card} style={{ marginTop: 16 }}>
          <div className={s.cardHeader}><h2>Active Room Orders</h2></div>
          <div className={s.orderList}>
            {orders.map(o => (
              <div key={o.id} className={s.orderRow}>
                <div className={s.orderRoom}>Room {o.room_number}</div>
                <div className={s.orderItems}>{(o.items||[]).map(i => i.name).join(', ')}</div>
                <div className={`${s.orderStatus} ${s['os_'+o.status]}`}>{o.status?.replace('_',' ')}</div>
                <div className={s.orderTotal}>₹ {o.total}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Guest QR Generator ── */}
      <QRGenerator rooms={rooms} />
    </div>
  )
}

function QRGenerator({ rooms }) {
  const [selectedRoom, setSelectedRoom] = useState('')
  const url = selectedRoom ? generateQRUrl(HOTEL_ID, selectedRoom) : null
  const qrApiUrl = url ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(url)}` : null

  return (
    <div className={s.card} style={{ marginTop: 16 }}>
      <div className={s.cardHeader}>
        <h2>Guest QR Codes</h2>
        <span className={s.count}>Print & place in rooms</span>
      </div>
      <div className={s.qrRow}>
        <div className={s.qrLeft}>
          <p className={s.qrDesc}>
            Select a room to generate its QR code. Guests scan this to open AURA on their device — no app download needed.
          </p>
          <select
            className={s.qrSelect}
            value={selectedRoom}
            onChange={e => setSelectedRoom(e.target.value)}
          >
            <option value="">— Select a room —</option>
            {rooms.map(r => (
              <option key={r.id} value={r.id}>
                Room {r.id} ({r.type || 'standard'})
              </option>
            ))}
          </select>
          {url && (
            <div className={s.qrUrl}>
              <span className={s.qrUrlLabel}>URL:</span>
              <code className={s.qrUrlText}>{url}</code>
            </div>
          )}
        </div>
        <div className={s.qrRight}>
          {qrApiUrl ? (
            <div className={s.qrBox}>
              <img src={qrApiUrl} alt={`QR for room ${selectedRoom}`} className={s.qrImg} />
              <div className={s.qrRoomLabel}>Room {selectedRoom}</div>
              <a className={s.qrDownload} href={qrApiUrl} download={`room-${selectedRoom}-qr.png`} target="_blank" rel="noreferrer">
                ↓ Download PNG
              </a>
            </div>
          ) : (
            <div className={s.qrPlaceholder}>Select a room to preview QR</div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value, sub, color }) {
  return (
    <div className={s.statCard}>
      <div className={s.statVal} style={{ color: color === 'gold' ? 'var(--gold)' : 'var(--teal)' }}>{value}</div>
      <div className={s.statLabel}>{label}</div>
      <div className={s.statSub}>{sub}</div>
    </div>
  )
}

function TicketRow({ ticket }) {
  const icons = { room_dining: '🍽', housekeeping: '🧹', maintenance: '🔧', checkout: '🚪', complaint: '⚠' }
  return (
    <div className={`${s.ticketRow} ${ticket.priority === 'high' ? s.ticketHigh : ''}`}>
      <div className={s.ticketIcon}>{icons[ticket.type] || '📋'}</div>
      <div className={s.ticketInfo}>
        <div className={s.ticketRoom}>Room {ticket.room_number}</div>
        <div className={s.ticketDesc}>{ticket.description}</div>
      </div>
      <div className={`${s.prioBadge} ${ticket.priority === 'high' ? s.prioHigh : ticket.priority === 'medium' ? s.prioMed : s.prioLow}`}>
        {ticket.priority}
      </div>
    </div>
  )
}
