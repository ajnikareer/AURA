/**
 * Tickets — full ticket management page for hotel admins.
 * Filter by status / priority / type. Assign, escalate, resolve inline.
 */
import React, { useState, useEffect } from 'react'
import {
  collection, query, orderBy, onSnapshot, doc, updateDoc, where
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import styles from './Tickets.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

const SvgIcon = ({ children }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: 'middle' }}>{children}</svg>
)

const TYPE_ICONS = {
  room_dining: <SvgIcon><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></SvgIcon>,
  housekeeping: <SvgIcon><path d="M12 2L4 7v13a1 1 0 001 1h14a1 1 0 001-1V7l-8-5z"/><path d="M9 22V12h6v10"/></SvgIcon>,
  maintenance: <SvgIcon><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></SvgIcon>,
  checkout: <SvgIcon><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/><path d="M6 8v-2a2 2 0 012-2h8a2 2 0 012 2v2"/></SvgIcon>,
  complaint: <SvgIcon><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></SvgIcon>,
  amenity_request: <SvgIcon><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></SvgIcon>,
  other: <SvgIcon><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></SvgIcon>,
}

const STATUS_COLORS = {
  open:        { bg: 'rgba(201,149,108,.12)', text: '#C9956C', label: 'Open' },
  in_progress: { bg: 'rgba(124,58,237,.12)',  text: '#7C3AED', label: 'In Progress' },
  escalated:   { bg: 'rgba(220,80,60,.12)',   text: '#E06050', label: 'Escalated' },
  closed:      { bg: 'rgba(100,120,140,.1)',  text: '#5A6A7A', label: 'Closed' },
}

const PRIORITY_COLORS = {
  high:   { bg: 'rgba(220,80,60,.12)',   text: '#E06050' },
  medium: { bg: 'rgba(201,149,108,.12)', text: '#C9956C' },
  low:    { bg: 'rgba(124,58,237,.1)',   text: '#7C3AED' },
}

function ageText(ts) {
  if (!ts) return '—'
  const ms = Date.now() - ts.toMillis()
  const m  = Math.floor(ms / 60000)
  if (m < 60) return `${m}m`
  const h  = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

export default function Tickets() {
  const [tickets, setTickets]         = useState([])
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterPriority, setFilterPriority] = useState('all')
  const [filterType, setFilterType]   = useState('all')
  const [search, setSearch]           = useState('')
  const [expanded, setExpanded]       = useState(null)

  useEffect(() => {
    const q = query(
      collection(db, 'hotels', HOTEL_ID, 'tickets'),
      orderBy('created_at', 'desc')
    )
    return onSnapshot(q, snap =>
      setTickets(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  const setStatus = async (id, status) => {
    await updateDoc(doc(db, 'hotels', HOTEL_ID, 'tickets', id), { status })
  }
  const setPriority = async (id, priority) => {
    await updateDoc(doc(db, 'hotels', HOTEL_ID, 'tickets', id), { priority })
  }
  const setAssigned = async (id, assigned_to) => {
    await updateDoc(doc(db, 'hotels', HOTEL_ID, 'tickets', id), { assigned_to })
  }

  const filtered = tickets.filter(t => {
    if (filterStatus !== 'all' && t.status !== filterStatus) return false
    if (filterPriority !== 'all' && t.priority !== filterPriority) return false
    if (filterType !== 'all' && t.type !== filterType) return false
    if (search && !`${t.room_number} ${t.description}`.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const stats = {
    open:        tickets.filter(t => t.status === 'open').length,
    in_progress: tickets.filter(t => t.status === 'in_progress').length,
    escalated:   tickets.filter(t => t.status === 'escalated').length,
    closed:      tickets.filter(t => t.status === 'closed').length,
  }

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Ticket Management</h1>
          <p className={styles.sub}>{filtered.length} of {tickets.length} tickets</p>
        </div>
      </div>

      {/* Stats strip */}
      <div className={styles.statsRow}>
        {Object.entries(stats).map(([key, val]) => (
          <button
            key={key}
            className={`${styles.statChip} ${filterStatus === key ? styles.statActive : ''}`}
            onClick={() => setFilterStatus(filterStatus === key ? 'all' : key)}
            style={filterStatus === key ? { borderColor: STATUS_COLORS[key]?.text, color: STATUS_COLORS[key]?.text } : {}}
          >
            <span className={styles.statNum}>{val}</span>
            <span className={styles.statLabel}>{STATUS_COLORS[key]?.label}</span>
          </button>
        ))}
        <button
          className={`${styles.statChip} ${filterStatus === 'all' ? styles.statActive : ''}`}
          onClick={() => setFilterStatus('all')}
        >
          <span className={styles.statNum}>{tickets.length}</span>
          <span className={styles.statLabel}>All</span>
        </button>
      </div>

      {/* Filters */}
      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search room, description…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className={styles.select} value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
          <option value="all">All priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select className={styles.select} value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="all">All types</option>
          <option value="room_dining">Room Dining</option>
          <option value="housekeeping">Housekeeping</option>
          <option value="maintenance">Maintenance</option>
          <option value="checkout">Checkout</option>
          <option value="complaint">Complaint</option>
          <option value="amenity_request">Amenity Request</option>
        </select>
      </div>

      {/* Table */}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Type</th>
              <th>Room</th>
              <th>Description</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Age</th>
              <th>Assigned To</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={8} className={styles.empty}>No tickets found</td></tr>
            )}
            {filtered.map(t => {
              const sc = STATUS_COLORS[t.status] || STATUS_COLORS.open
              const pc = PRIORITY_COLORS[t.priority] || PRIORITY_COLORS.low
              const isExpanded = expanded === t.id
              const isSLA = t.priority === 'high' && t.created_at && (Date.now() - t.created_at.toMillis()) > 15 * 60 * 1000

              return (
                <React.Fragment key={t.id}>
                  <tr
                    className={`${styles.row} ${isSLA ? styles.rowSLA : ''}`}
                    onClick={() => setExpanded(isExpanded ? null : t.id)}
                  >
                    <td><span className={styles.typeIcon}>{TYPE_ICONS[t.type] || TYPE_ICONS.other}</span> {t.type?.replace(/_/g, ' ')}</td>
                    <td className={styles.roomCell}>Room {t.room_number}</td>
                    <td className={styles.descCell}>{t.description}</td>
                    <td>
                      <span className={styles.badge} style={{ background: pc.bg, color: pc.text }}>
                        {t.priority}
                      </span>
                    </td>
                    <td>
                      <span className={styles.badge} style={{ background: sc.bg, color: sc.text }}>
                        {sc.label}
                      </span>
                    </td>
                    <td className={styles.ageCell}>
                      {ageText(t.created_at)}
                      {isSLA && <span className={styles.slaTag}> SLA</span>}
                    </td>
                    <td className={styles.assignCell}>{t.assigned_to || <span className={styles.unassigned}>Unassigned</span>}</td>
                    <td className={styles.actionsCell} onClick={e => e.stopPropagation()}>
                      {t.status === 'open' && (
                        <button className={`${styles.btn} ${styles.btnAccept}`} onClick={() => setStatus(t.id, 'in_progress')}>Accept</button>
                      )}
                      {t.status === 'in_progress' && (
                        <button className={`${styles.btn} ${styles.btnResolve}`} onClick={() => setStatus(t.id, 'closed')}>Resolve</button>
                      )}
                      {t.status !== 'closed' && t.status !== 'escalated' && (
                        <button className={`${styles.btn} ${styles.btnEscalate}`} onClick={() => { setStatus(t.id, 'escalated'); setPriority(t.id, 'high') }}>Escalate</button>
                      )}
                    </td>
                  </tr>
                  {isExpanded && t.items && (
                    <tr className={styles.expandRow}>
                      <td colSpan={8}>
                        <div className={styles.orderItems}>
                          <span className={styles.orderLabel}>Order items:</span>
                          {t.items.map((item, i) => (
                            <span key={i} className={styles.orderItem}>
                              {item.name} ×{item.quantity} — ₹{item.price * item.quantity}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
