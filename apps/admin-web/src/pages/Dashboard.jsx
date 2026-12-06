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
        <div className={s.liveTag}><span className={s.liveDot} /> Live</div>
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
            {tickets.length === 0 && <div className={s.empty}>No open tickets <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{display:'inline',verticalAlign:'middle'}}><path d="M20 6L9 17l-5-5"/></svg></div>}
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
      <div className={s.statVal} style={{ color: color === 'gold' ? 'var(--gold)' : 'var(--primary)' }}>{value}</div>
      <div className={s.statLabel}>{label}</div>
      <div className={s.statSub}>{sub}</div>
    </div>
  )
}

function TicketRow({ ticket }) {
  const svgProps = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const icons = {
    room_dining:   <svg {...svgProps}><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></svg>,
    housekeeping:  <svg {...svgProps}><path d="M12 2v8"/><path d="M4.93 10.93l2.83 2.83"/><path d="M2 18h20"/><path d="M6 18v4"/><path d="M18 18v4"/></svg>,
    maintenance:   <svg {...svgProps}><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>,
    checkout:      <svg {...svgProps}><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/></svg>,
    complaint:     <svg {...svgProps}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  }
  const defaultIcon = <svg {...svgProps}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>
  return (
    <div className={`${s.ticketRow} ${ticket.priority === 'high' ? s.ticketHigh : ''}`}>
      <div className={s.ticketIcon}>{icons[ticket.type] || defaultIcon}</div>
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
