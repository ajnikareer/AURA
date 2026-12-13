/**
 * GuestRequests — Unified control center replacing Dashboard + Tickets.
 * Real-time feed of all guest requests with SLA tracking, staff assignment, and status management.
 */
import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  collection, query, orderBy, onSnapshot, doc, updateDoc, where
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import s from './GuestRequests.module.css'

const HOTEL_ID    = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const BACKEND_URL = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_BACKEND_URL || 'https://aura-backend-us-sem5hyzlrq-uc.a.run.app'
const SLA_THRESHOLD_MS = 15 * 60 * 1000 // 15 minutes

/* ── SVG Icon wrapper ──────────────────────────────────────────────────────── */
const Ic = ({ children, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)

/* ── Type icons ────────────────────────────────────────────────────────────── */
const TYPE_ICONS = {
  room_dining:     <Ic><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></Ic>,
  housekeeping:    <Ic><path d="M12 2L4 7v13a1 1 0 001 1h14a1 1 0 001-1V7l-8-5z"/><path d="M9 22V12h6v10"/></Ic>,
  maintenance:     <Ic><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></Ic>,
  checkout:        <Ic><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/><path d="M6 8v-2a2 2 0 012-2h8a2 2 0 012 2v2"/></Ic>,
  complaint:       <Ic><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></Ic>,
  amenity_request: <Ic><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></Ic>,
  order:           <Ic><rect x="2" y="3" width="20" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 11h5"/><path d="M8 15h3"/></Ic>,
}
const DEFAULT_ICON = <Ic><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></Ic>

/* ── Department mapping for staff filtering ────────────────────────────────── */
const TYPE_TO_DEPT = {
  room_dining:     'f&b',
  housekeeping:    'housekeeping',
  maintenance:     'maintenance',
  amenity_request: 'housekeeping',
  checkout:        'front_desk',
  complaint:       'management',
}

/* ── Status / priority badge configs ───────────────────────────────────────── */
const STATUS_CFG = {
  open:        { bg: 'rgba(201,149,108,.12)', color: '#C9956C', label: 'Open' },
  in_progress: { bg: 'rgba(124,58,237,.12)',  color: '#7C3AED', label: 'In Progress' },
  escalated:   { bg: 'rgba(220,80,60,.12)',   color: '#E06050', label: 'Escalated' },
  closed:      { bg: 'rgba(100,120,140,.1)',  color: '#5A6A7A', label: 'Closed' },
  resolved:    { bg: 'rgba(16,185,129,.12)',  color: '#10B981', label: 'Resolved' },
  received:    { bg: 'rgba(100,120,200,.12)', color: '#6B82C8', label: 'Received' },
  preparing:   { bg: 'rgba(201,149,108,.12)', color: '#C9956C', label: 'Preparing' },
  ready:       { bg: 'rgba(16,185,129,.12)',  color: '#10B981', label: 'Ready' },
  on_the_way:  { bg: 'rgba(124,58,237,.12)',  color: '#7C3AED', label: 'On the Way' },
  delivering:  { bg: 'rgba(124,58,237,.12)',  color: '#7C3AED', label: 'Delivering' },
  delivered:   { bg: 'rgba(100,120,140,.1)',  color: '#5A6A7A', label: 'Delivered' },
}

const PRIO_CFG = {
  critical: { bg: 'rgba(220,38,38,.18)',  color: '#EF4444' },
  high:     { bg: 'rgba(220,80,60,.12)',  color: '#E06050' },
  medium:   { bg: 'rgba(201,149,108,.12)', color: '#C9956C' },
  low:      { bg: 'rgba(124,58,237,.1)',  color: '#7C3AED' },
}

/* ── Helpers ───────────────────────────────────────────────────────────────── */
function ageText(ts) {
  if (!ts) return '--'
  const ms = Date.now() - (ts.toMillis ? ts.toMillis() : ts)
  const m = Math.floor(ms / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

function isSLABreach(item) {
  if (item._source === 'order') return false
  if (item.priority !== 'high' && item.priority !== 'critical') return false
  if (item.status === 'closed' || item.status === 'resolved') return false
  if (!item.created_at) return false
  const ms = Date.now() - (item.created_at.toMillis ? item.created_at.toMillis() : item.created_at)
  return ms > SLA_THRESHOLD_MS
}

function isOpen(item) {
  return item.status === 'open' || item.status === 'received'
}

function isInProgress(item) {
  return ['in_progress', 'preparing', 'ready', 'on_the_way', 'delivering'].includes(item.status)
}

/* ── Filter definitions ────────────────────────────────────────────────────── */
const FILTERS = [
  { id: 'all',           label: 'All' },
  { id: 'open',          label: 'Open' },
  { id: 'in_progress',   label: 'In Progress' },
  { id: 'sla_breach',    label: 'SLA Breach' },
  { id: 'room_dining',   label: 'Room Dining' },
  { id: 'housekeeping',  label: 'Housekeeping' },
  { id: 'maintenance',   label: 'Maintenance' },
  { id: 'amenity_request', label: 'Amenity' },
]

/* ══════════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ══════════════════════════════════════════════════════════════════════════════ */
export default function GuestRequests() {
  const [tickets, setTickets] = useState([])
  const [orders, setOrders]   = useState([])
  const [filter, setFilter]   = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')
  const [search, setSearch]   = useState('')
  const [now, setNow]         = useState(Date.now())
  const [maintAlerts, setMaintAlerts]         = useState(null)   // { alerts, ai_summary }
  const [maintExpanded, setMaintExpanded]     = useState(false)
  const [maintLoading, setMaintLoading]       = useState(false)

  // Fetch maintenance alerts once on mount
  useEffect(() => {
    setMaintLoading(true)
    fetch(`${BACKEND_URL}/api/admin/maintenance-alerts?hotel_id=${HOTEL_ID}`)
      .then(r => r.json())
      .then(data => { setMaintAlerts(data); setMaintLoading(false) })
      .catch(() => setMaintLoading(false))
  }, [])

  // Tick every 30s for live age/SLA counters
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(iv)
  }, [])

  // ── Firestore listeners ──
  useEffect(() => {
    const qTickets = query(
      collection(db, 'hotels', HOTEL_ID, 'tickets'),
      orderBy('created_at', 'desc')
    )
    return onSnapshot(qTickets, snap =>
      setTickets(snap.docs.map(d => ({ id: d.id, ...d.data(), _source: 'ticket' })))
    )
  }, [])

  useEffect(() => {
    const qOrders = query(
      collection(db, 'hotels', HOTEL_ID, 'orders'),
      orderBy('created_at', 'desc')
    )
    return onSnapshot(qOrders, snap =>
      setOrders(snap.docs.map(d => ({ id: d.id, ...d.data(), _source: 'order', type: 'room_dining' })))
    )
  }, [])

  // ── Merged + sorted feed ──
  const allItems = useMemo(() => {
    const merged = [...tickets, ...orders]
    // SLA breaches float to top, then by created_at desc
    merged.sort((a, b) => {
      const aSLA = isSLABreach(a) ? 1 : 0
      const bSLA = isSLABreach(b) ? 1 : 0
      if (aSLA !== bSLA) return bSLA - aSLA
      const aTs = a.created_at?.toMillis ? a.created_at.toMillis() : (a.created_at || 0)
      const bTs = b.created_at?.toMillis ? b.created_at.toMillis() : (b.created_at || 0)
      return bTs - aTs
    })
    return merged
  }, [tickets, orders, now])

  // ── Filter ──
  const DEPT_FILTER_MAP = {
    'f&b':          ['room_dining', 'f&b'],
    'housekeeping': ['housekeeping', 'amenity_request'],
    'maintenance':  ['maintenance'],
    'front_desk':   ['front_desk', 'complaint', 'request_checkout'],
    'spa':          ['spa', 'book_spa'],
    'concierge':    ['concierge', 'taxi', 'airport_transfer', 'laundry', 'wake_up_call'],
  }
  const filtered = useMemo(() => {
    let items = allItems
    if (filter === 'open')        items = items.filter(isOpen)
    if (filter === 'in_progress') items = items.filter(isInProgress)
    if (filter === 'sla_breach')  items = items.filter(isSLABreach)
    if (['room_dining', 'housekeeping', 'maintenance', 'amenity_request'].includes(filter)) {
      items = items.filter(i => i.type === filter)
    }
    // Department filter
    if (deptFilter !== 'all') {
      const deptTypes = DEPT_FILTER_MAP[deptFilter] || []
      items = items.filter(i =>
        (i.department && i.department.toLowerCase() === deptFilter) ||
        deptTypes.includes((i.type || '').toLowerCase()) ||
        deptTypes.includes((i.issue_type || '').toLowerCase())
      )
    }
    if (search.trim()) {
      const q = search.toLowerCase()
      items = items.filter(i =>
        `${i.room_number} ${i.description || ''} ${i.guest_name || ''}`.toLowerCase().includes(q)
      )
    }
    return items
  }, [allItems, filter, deptFilter, search])

  // ── Stats ──
  const stats = useMemo(() => {
    const openCount     = allItems.filter(isOpen).length
    const progressCount = allItems.filter(isInProgress).length
    const slaCount      = allItems.filter(isSLABreach).length

    // Avg response: for tickets that have moved past 'open', compute delta
    const responded = tickets.filter(t => t.status !== 'open' && t.created_at && t.responded_at)
    let avgResp = '--'
    if (responded.length > 0) {
      const totalMs = responded.reduce((sum, t) => {
        const c = t.created_at.toMillis ? t.created_at.toMillis() : t.created_at
        const r = t.responded_at.toMillis ? t.responded_at.toMillis() : t.responded_at
        return sum + (r - c)
      }, 0)
      const avgMin = Math.round(totalMs / responded.length / 60000)
      avgResp = avgMin < 60 ? `${avgMin}m` : `${Math.round(avgMin / 60)}h`
    }

    return { openCount, progressCount, slaCount, avgResp }
  }, [allItems, tickets, now])

  // Actions removed — AI backend handles assignment, escalation, and status transitions automatically

  return (
    <div className={s.page}>
      {/* Header */}
      <div className={s.header}>
        <div className={s.headerLeft}>
          <h1 className={s.title}>Guest Requests</h1>
          <div className={s.liveTag}>
            <span className={s.liveDot} />
            Live
          </div>
        </div>
        <div className={s.headerRight}>
          <div className={s.searchWrap}>
            <span className={s.searchIcon}>
              <Ic size={14}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></Ic>
            </span>
            <input
              className={s.searchInput}
              placeholder="Search room, guest, description..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Maintenance Alert Banner */}
      {!maintLoading && maintAlerts && maintAlerts.alerts && maintAlerts.alerts.length > 0 && (
        <div style={{
          margin: '0 0 10px',
          background: 'rgba(37,99,235,.08)',
          border: '1px solid rgba(37,99,235,.25)',
          borderRadius: 10,
          overflow: 'hidden',
        }}>
          <button
            onClick={() => setMaintExpanded(e => !e)}
            style={{
              width: '100%', background: 'none', border: 'none', cursor: 'pointer',
              padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left',
            }}
          >
            <span style={{ fontSize: 14 }}>🔧</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#2563EB', flex: 1 }}>
              Preventive Maintenance — {maintAlerts.alerts.length} alert{maintAlerts.alerts.length > 1 ? 's' : ''} detected
            </span>
            <span style={{ fontSize: 11, color: '#2563EB' }}>{maintExpanded ? '▲ Hide' : '▼ Show'}</span>
          </button>
          {maintExpanded && (
            <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {maintAlerts.ai_summary && (
                <div style={{ fontSize: 11, color: 'var(--dim)', fontStyle: 'italic', marginBottom: 4 }}>
                  ✦ {maintAlerts.ai_summary}
                </div>
              )}
              {maintAlerts.alerts.map((alert, i) => (
                <div key={i} style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: alert.severity === 'high' ? 'rgba(239,68,68,.08)' : 'rgba(245,158,11,.08)',
                  border: `1px solid ${alert.severity === 'high' ? 'rgba(239,68,68,.2)' : 'rgba(245,158,11,.2)'}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                    <span style={{
                      fontSize: 9, fontWeight: 800, padding: '1px 6px', borderRadius: 4,
                      background: alert.severity === 'high' ? 'rgba(239,68,68,.15)' : 'rgba(245,158,11,.15)',
                      color: alert.severity === 'high' ? '#EF4444' : '#F59E0B',
                      textTransform: 'uppercase',
                    }}>{alert.severity}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)' }}>{alert.title}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--dim)' }}>{alert.description}</div>
                  <div style={{ fontSize: 10, color: '#2563EB', marginTop: 3 }}>→ {alert.recommendation}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stats Row */}
      <div className={s.statsRow}>
        <StatCard label="Open Requests" value={stats.openCount} accent={stats.openCount > 0 ? '#C9956C' : 'var(--primary)'} />
        <StatCard label="In Progress" value={stats.progressCount} accent="var(--primary)" />
        <StatCard label="SLA Breaches" value={stats.slaCount} accent={stats.slaCount > 0 ? '#E06050' : 'var(--primary)'} pulse={stats.slaCount > 0} />
        <StatCard label="Avg Response" value={stats.avgResp} accent="var(--primary)" />
      </div>

      {/* Status Filter Chips */}
      <div className={s.filtersRow}>
        {FILTERS.map(f => (
          <button
            key={f.id}
            className={`${s.chip} ${filter === f.id ? s.chipActive : ''}`}
            onClick={() => setFilter(filter === f.id ? 'all' : f.id)}
          >
            {f.label}
            {f.id === 'sla_breach' && stats.slaCount > 0 && (
              <span className={s.chipBadge}>{stats.slaCount}</span>
            )}
          </button>
        ))}
      </div>

      {/* Request Cards Feed */}
      <div className={s.feed}>
        {filtered.length === 0 && (
          <div className={s.empty}>
            <Ic size={32}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/></Ic>
            <div className={s.emptyText}>No requests found</div>
          </div>
        )}
        {filtered.map(item => (
          <RequestCard
            key={`${item._source}-${item.id}`}
            item={item}
            isBreach={isSLABreach(item)}
          />
        ))}
      </div>
    </div>
  )
}

/* ── Stat Card ─────────────────────────────────────────────────────────────── */
function StatCard({ label, value, accent, pulse }) {
  return (
    <div className={`${s.statCard} ${pulse ? s.statPulse : ''}`}>
      <div className={s.statVal} style={{ color: accent }}>{value}</div>
      <div className={s.statLabel}>{label}</div>
    </div>
  )
}

/* ── Request Card ──────────────────────────────────────────────────────────── */
function RequestCard({ item, isBreach }) {
  const isOrder   = item._source === 'order'
  const typeKey   = item.type || 'other'
  const icon      = TYPE_ICONS[typeKey] || DEFAULT_ICON
  const statusCfg = STATUS_CFG[item.status] || STATUS_CFG.open
  const prioCfg   = PRIO_CFG[item.priority] || PRIO_CFG.low
  const age       = ageText(item.created_at)

  const description = isOrder
    ? (item.items || []).map(i => `${i.name || 'Item'} x${i.quantity || i.qty || 1}`).join(', ') || 'Room dining order'
    : item.description || '--'

  return (
    <div className={`${s.card} ${isBreach ? s.cardBreach : ''}`}>
      {/* Top row: icon + room + age */}
      <div className={s.cardTopRow}>
        <div className={`${s.cardIcon} ${isBreach ? s.cardIconBreach : ''}`}>
          {icon}
        </div>
        <span className={s.cardRoom}>Room {item.room_number}</span>
        <span className={s.cardAge}>{age}</span>
      </div>

      {/* Body */}
      <div className={s.cardBody}>
        {item.guest_name && <div className={s.cardGuest}>{item.guest_name}</div>}
        <div className={s.cardDesc}>{description}</div>

        <div className={s.cardMeta}>
          {/* Department badge */}
          {(item.department || item.issue_type) && (() => {
            const dept = (item.department || item.issue_type || '').toLowerCase()
            const DEPT_COLORS = { 'f&b': '#D97706', 'room_dining': '#D97706', housekeeping: '#059669', maintenance: '#2563EB', spa: '#7C3AED', front_desk: '#6B7280', concierge: '#0891B2', security: '#DC2626' }
            const DEPT_LABELS = { 'f&b': 'F&B', 'room_dining': 'F&B', housekeeping: 'Housekeeping', maintenance: 'Maintenance', spa: 'Spa', front_desk: 'Front Desk', concierge: 'Concierge', security: 'Security' }
            const col = DEPT_COLORS[dept] || 'var(--primary)'
            const lbl = DEPT_LABELS[dept] || dept
            return <span className={s.badge} style={{ background: col + '18', color: col, borderColor: col + '40' }}>{lbl}</span>
          })()}
          {/* Priority badge (not for orders) */}
          {!isOrder && item.priority && (
            <span className={s.badge} style={{ background: prioCfg.bg, color: prioCfg.color }}>
              {item.priority}
            </span>
          )}
          {/* Status badge */}
          <span className={s.badge} style={{ background: statusCfg.bg, color: statusCfg.color }}>
            {statusCfg.label}
          </span>
          {/* SLA breach tag */}
          {isBreach && <span className={s.slaTag}>SLA</span>}
          {/* Order total */}
          {item.total != null && (
            <span className={s.orderTotal}>₹{item.total}</span>
          )}
          {/* Assigned staff / Kitchen KDS — right-aligned in the bottom-right corner */}
          {(item.assigned_to || isOrder) && (
            <div className={s.assignedRow} title={isOrder ? 'Kitchen KDS' : `Assigned to ${item.assigned_to}`}>
              {isOrder ? (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22c4-2 8-6 8-12 0-2-1-3-2-4l-3 2c-1-2-2-4-3-5-1 1-2 3-3 5l-3-2c-1 1-2 2-2 4 0 6 4 10 8 12z"/></svg>
              ) : (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              )}
              {isOrder ? 'Kitchen' : item.assigned_to}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
