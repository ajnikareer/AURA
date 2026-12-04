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

const TYPE_ICONS = {
  room_dining: '🍽',
  housekeeping: '🧹',
  maintenance: '🔧',
  checkout: '🚪',
  complaint: '⚠️',
  amenity_request: '🛎',
  other: '📋',
}

const STATUS_COLORS = {
  open:        { bg: 'rgba(201,149,108,.12)', text: '#C9956C', label: 'Open' },
  in_progress: { bg: 'rgba(30,200,176,.12)',  text: '#1EC8B0', label: 'In Progress' },
  escalated:   { bg: 'rgba(220,80,60,.12)',   text: '#E06050', label: 'Escalated' },
  closed:      { bg: 'rgba(100,120,140,.1)',  text: '#5A6A7A', label: 'Closed' },
}

const PRIORITY_COLORS = {
  high:   { bg: 'rgba(220,80,60,.12)',   text: '#E06050' },
  medium: { bg: 'rgba(201,149,108,.12)', text: '#C9956C' },
  low:    { bg: 'rgba(30,200,176,.1)',   text: '#1EC8B0' },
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
                    <td><span className={styles.typeIcon}>{TYPE_ICONS[t.type] || '📋'}</span> {t.type?.replace(/_/g, ' ')}</td>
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
                      {isSLA && <span className={styles.slaTag}> ⚠</span>}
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
