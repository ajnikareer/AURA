import React, { useState, useEffect } from 'react'
import {
  collection, query, orderBy, limit, onSnapshot
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import s from './Analytics.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

const TYPE_LABELS = {
  housekeeping: 'Housekeeping',
  maintenance:  'Maintenance',
  room_dining:  'Room Dining',
  complaint:    'Complaint',
  other:        'Other',
}

const SLA_TARGETS = {
  housekeeping: 15,
  maintenance:  30,
  room_dining:  25,
}

function minutesAgo(ts) {
  if (!ts) return null
  const ms = ts?.toMillis ? ts.toMillis() : new Date(ts).getTime()
  return Math.round((Date.now() - ms) / 60000)
}

function todayStart() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

function BarRow({ label, count, total, color = 'var(--primary)' }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return (
    <div className={s.barRow}>
      <div className={s.barLabel}>{label}</div>
      <div className={s.barTrack}>
        <div style={{ width: `${pct}%`, height: 8, background: color, borderRadius: 4, transition: 'width .4s ease' }} />
      </div>
      <div className={s.barCount}>{count}</div>
      <div className={s.barPct}>{pct}%</div>
    </div>
  )
}

function SlaCard({ type, label, targetMin, tickets }) {
  const relevant = tickets.filter(t => t.type === type)
  if (relevant.length === 0) {
    return (
      <div className={s.slaCard}>
        <div className={s.slaLabel}>{label}</div>
        <div className={s.slaTarget}>Target &lt;{targetMin} min</div>
        <div className={`${s.slaPct} ${s.slaNeutral}`}>—</div>
        <div className={s.slaSub}>No data</div>
      </div>
    )
  }
  const met = relevant.filter(t => {
    const age = minutesAgo(t.created_at)
    if (age === null) return false
    if (t.status === 'resolved' && t.resolved_at) {
      const resMs = t.resolved_at?.toMillis ? t.resolved_at.toMillis() : new Date(t.resolved_at).getTime()
      const creMs = t.created_at?.toMillis ? t.created_at.toMillis() : new Date(t.created_at).getTime()
      return (resMs - creMs) / 60000 <= targetMin
    }
    // For open tickets, check age
    return age <= targetMin
  }).length
  const pct = Math.round((met / relevant.length) * 100)
  const cls = pct >= 80 ? s.slaGreen : pct >= 60 ? s.slaYellow : s.slaRed
  return (
    <div className={s.slaCard}>
      <div className={s.slaLabel}>{label}</div>
      <div className={s.slaTarget}>Target &lt;{targetMin} min</div>
      <div className={`${s.slaPct} ${cls}`}>{pct}%</div>
      <div className={s.slaSub}>{met}/{relevant.length} tickets</div>
    </div>
  )
}

export default function Analytics() {
  const [tickets, setTickets] = useState([])
  const [orders, setOrders]   = useState([])

  useEffect(() => {
    const q = query(
      collection(db, 'hotels', HOTEL_ID, 'tickets'),
      orderBy('created_at', 'desc'),
      limit(200)
    )
    return onSnapshot(q, snap =>
      setTickets(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  useEffect(() => {
    const q = query(
      collection(db, 'hotels', HOTEL_ID, 'orders'),
      orderBy('created_at', 'desc'),
      limit(200)
    )
    return onSnapshot(q, snap =>
      setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  // ── Computed stats ──────────────────────────────────────────
  const todayMs = todayStart().getTime()

  const openTickets    = tickets.filter(t => t.status === 'open')
  const resolvedToday  = tickets.filter(t => {
    if (t.status !== 'resolved' && t.status !== 'closed') return false
    const ts = t.resolved_at || t.updated_at || t.created_at
    const ms = ts?.toMillis ? ts.toMillis() : new Date(ts || 0).getTime()
    return ms >= todayMs
  })

  const ordersToday = orders.filter(o => {
    const ms = o.created_at?.toMillis ? o.created_at.toMillis() : new Date(o.created_at || 0).getTime()
    return ms >= todayMs
  })

  const openAges = openTickets.map(t => minutesAgo(t.created_at)).filter(a => a !== null)
  const avgAge   = openAges.length ? Math.round(openAges.reduce((a, b) => a + b, 0) / openAges.length) : 0

  // Ticket type counts
  const ticketTypes = ['housekeeping', 'maintenance', 'room_dining', 'complaint', 'other']
  const typeCounts  = {}
  ticketTypes.forEach(t => { typeCounts[t] = tickets.filter(x => (x.type || 'other') === t).length })
  typeCounts.other  = tickets.filter(x => !ticketTypes.slice(0, 4).includes(x.type)).length
  const totalTickets = tickets.length

  // Order status counts
  const orderStatuses = ['received', 'preparing', 'ready', 'delivered']
  const statusCounts  = {}
  orderStatuses.forEach(st => { statusCounts[st] = orders.filter(o => o.status === st).length })
  const totalOrders = orders.length

  // Recent activity — last 10 open tickets
  const recent = openTickets.slice(0, 10)

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className={s.page}>
      {/* Header */}
      <div className={s.pageHeader}>
        <h1>Analytics</h1>
        <div className={s.liveTag}><span className={s.liveDot} /> Live</div>
        <div className={s.dateTag}>{today}</div>
      </div>

      {/* KPI Row */}
      <div className={s.statsRow}>
        <div className={s.statCard}>
          <div className={s.statLabel}>Open Tickets</div>
          <div className={`${s.statVal} ${openTickets.length > 5 ? s.valRed : ''}`}>{openTickets.length}</div>
          <div className={s.statSub}>{openTickets.length > 5 ? 'Needs attention' : 'All good'}</div>
        </div>
        <div className={s.statCard}>
          <div className={s.statLabel}>Orders Today</div>
          <div className={s.statVal}>{ordersToday.length}</div>
          <div className={s.statSub}>across all statuses</div>
        </div>
        <div className={s.statCard}>
          <div className={s.statLabel}>Avg Ticket Age</div>
          <div className={`${s.statVal} ${avgAge > 20 ? s.valYellow : ''}`}>{avgAge}<span className={s.statUnit}> min</span></div>
          <div className={s.statSub}>{openAges.length} open tickets</div>
        </div>
        <div className={s.statCard}>
          <div className={s.statLabel}>Resolved Today</div>
          <div className={s.statVal}>{resolvedToday.length}</div>
          <div className={s.statSub}>tickets closed</div>
        </div>
      </div>

      <div className={s.mainGrid}>
        {/* Ticket breakdown */}
        <div className={s.card}>
          <div className={s.cardHeader}>
            <h2>Tickets by Type</h2>
            <span className={s.count}>{totalTickets} total</span>
          </div>
          {ticketTypes.map(type => (
            <BarRow
              key={type}
              label={TYPE_LABELS[type] || type}
              count={typeCounts[type] || 0}
              total={totalTickets}
              color={type === 'complaint' ? 'var(--gold)' : type === 'maintenance' ? '#8AA0D0' : 'var(--primary)'}
            />
          ))}
          {totalTickets === 0 && <div className={s.empty}>No ticket data yet</div>}
        </div>

        {/* Order status breakdown */}
        <div className={s.card}>
          <div className={s.cardHeader}>
            <h2>Orders by Status</h2>
            <span className={s.count}>{totalOrders} total</span>
          </div>
          {orderStatuses.map(st => (
            <BarRow
              key={st}
              label={st.charAt(0).toUpperCase() + st.slice(1)}
              count={statusCounts[st] || 0}
              total={totalOrders || 1}
              color={st === 'delivered' ? 'var(--primary)' : st === 'ready' ? '#64B464' : st === 'preparing' ? 'var(--gold)' : '#8AA0D0'}
            />
          ))}
          {totalOrders === 0 && <div className={s.empty}>No order data yet</div>}
        </div>
      </div>

      {/* SLA Compliance */}
      <div className={s.card} style={{ marginTop: 16 }}>
        <div className={s.cardHeader}>
          <h2>SLA Compliance</h2>
          <span className={s.count}>based on open + recent tickets</span>
        </div>
        <div className={s.slaGrid}>
          <SlaCard type="housekeeping" label="Housekeeping" targetMin={15} tickets={tickets} />
          <SlaCard type="maintenance"  label="Maintenance"  targetMin={30} tickets={tickets} />
          <SlaCard type="room_dining"  label="Room Dining"  targetMin={25} tickets={tickets} />
        </div>
      </div>

      {/* Recent Activity */}
      <div className={s.card} style={{ marginTop: 16 }}>
        <div className={s.cardHeader}>
          <h2>Recent Activity</h2>
          <span className={s.count}>last {recent.length} open tickets</span>
        </div>
        <div className={s.activityList}>
          {recent.map(t => {
            const age = minutesAgo(t.created_at)
            return (
              <div key={t.id} className={s.activityRow}>
                <span className={s.actRoom}>Room {t.room_number || t.room || '—'}</span>
                <span className={s.actType}>{TYPE_LABELS[t.type] || t.type || 'Unknown'}</span>
                <span className={s.actDesc}>{t.description || t.title || '—'}</span>
                <span className={`${s.actAge} ${age !== null && age > 20 ? s.actAgeWarn : ''}`}>
                  {age !== null ? `${age}m ago` : '—'}
                </span>
              </div>
            )
          })}
          {recent.length === 0 && <div className={s.empty}>No open tickets — great work!</div>}
        </div>
      </div>
    </div>
  )
}
