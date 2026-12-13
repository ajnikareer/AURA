/**
 * TicketFeed — main screen for staff.
 * Shows real-time tickets sorted by priority.
 * SLA breach banner appears when a high-priority ticket is > 15 min old.
 */
import React, { useEffect, useState } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  StatusBar, ScrollView,
} from 'react-native'
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

const HOTEL_ID = process.env.EXPO_PUBLIC_HOTEL_ID || 'demo-hotel'

const LIGHT = {
  bg:      '#EDE9FE',
  bg2:     '#FFFFFF',
  bg3:     'rgba(237,233,254,0.6)',
  text:    '#1E0A3C',
  dim:     '#64748B',
  border:  '#DDD6FE',
  primary: '#7C3AED',
  gold:    '#B45309',
  red:     '#EF4444',
  amber:   '#F59E0B',
  shadow:  'rgba(0,0,0,0.05)',
}
const DARK = {
  bg:      '#0D0A1A',
  bg2:     'rgba(20,15,40,0.85)',
  bg3:     'rgba(30,22,55,0.6)',
  text:    '#E8E0FF',
  dim:     '#9B8EC4',
  border:  'rgba(90,70,140,0.4)',
  primary: '#A78BFA',
  gold:    '#C9956C',
  red:     '#E05050',
  amber:   '#C9956C',
  shadow:  'rgba(0,0,0,0.3)',
}

const ICONS = {
  room_dining: 'F&B', housekeeping: 'HK', maintenance: 'MT',
  checkout: 'CO', complaint: 'AL', amenity_request: 'SR', other: 'GN',
}

const FILTERS = ['All', 'Open', 'In Progress', 'Resolved']

export default function TicketFeed({ navigation, darkMode, toggleDark, staffName }) {
  const [tickets, setTickets]         = useState([])
  const [now, setNow]                 = useState(Date.now())
  const [filter, setFilter]           = useState('All')
  const [showHandover, setShowHandover] = useState(false)
  const [handoverBrief, setHandoverBrief] = useState(null)
  const [handoverLoading, setHandoverLoading] = useState(false)

  const C = darkMode ? DARK : LIGHT
  const BACKEND_URL = (typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_BACKEND_URL : null) || 'https://aura-backend-us-sem5hyzlrq-uc.a.run.app'

  const fetchHandover = async () => {
    setHandoverLoading(true)
    try {
      const res = await fetch(`${BACKEND_URL}/api/admin/handover-brief?hotel_id=${HOTEL_ID}`, { method: 'POST' })
      const data = await res.json()
      setHandoverBrief(data)
      setShowHandover(true)
    } catch (e) {
      setHandoverBrief({ brief: `Could not generate brief: ${e.message}`, stats: {} })
      setShowHandover(true)
    } finally {
      setHandoverLoading(false)
    }
  }

  useEffect(() => {
    const q = query(
      collection(db, 'hotels', HOTEL_ID, 'tickets'),
      orderBy('created_at', 'desc')
    )
    return onSnapshot(q, snap =>
      setTickets(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  // Update clock every 30s to recalc SLA
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  const filtered = tickets.filter(t => {
    if (filter === 'Open')        return t.status === 'open'
    if (filter === 'In Progress') return t.status === 'in_progress'
    if (filter === 'Resolved')    return t.status === 'resolved' || t.status === 'closed'
    // All — hide closed/cancelled
    return !['resolved', 'closed', 'cancelled'].includes(t.status)
  })

  const openCount = tickets.filter(t => t.status === 'open').length

  const slaBreaches = tickets.filter(t => {
    if (t.priority !== 'high' && t.priority !== 'critical') return false
    if (t.status === 'resolved' || t.status === 'closed') return false
    const created = t.created_at?.toMillis?.() || 0
    return (now - created) > 15 * 60 * 1000
  })

  return (
    <View style={[styles.container, { backgroundColor: C.bg }]}>
      <StatusBar
        barStyle={darkMode ? 'light-content' : 'dark-content'}
        backgroundColor={C.bg2}
      />

      {/* Header */}
      <View style={[styles.header, { backgroundColor: C.bg2, borderBottomColor: C.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <svg width="32" height="32" viewBox="0 0 36 36" fill="none">
            <defs>
              <linearGradient id="auraGradStaffT" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6D28D9" />
                <stop offset="55%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="10" fill="url(#auraGradStaffT)" />
            <path d="M11 26L18 10L25 26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.5 21H22.5" stroke="#EDE9FE" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="7.2" r="1.6" fill="#FDE68A" />
          </svg>
          <View>
            <Text style={[styles.headerTitle, { color: darkMode ? '#F8FAFC' : '#000000' }]}>AURA Staff</Text>
            <Text style={[styles.headerSub, { color: C.dim }]}>Tickets · The Leela Palace</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          {Boolean(staffName) && (
            <View style={{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              backgroundColor: C.bg3, borderColor: C.border, borderWidth: 1,
              borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, maxWidth: 120,
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={C.primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: C.text }}>{staffName}</Text>
            </View>
          )}
          {openCount > 0 && (
            <View style={[styles.countBadge, { backgroundColor: C.red }]}>
              <Text style={styles.countBadgeText}>{openCount}</Text>
            </View>
          )}
          <TouchableOpacity
            style={[styles.darkToggle, { backgroundColor: C.bg3, borderColor: C.border }]}
            onPress={fetchHandover}
            activeOpacity={0.7}
            accessibilityLabel="Shift Handover"
            disabled={handoverLoading}
          >
            <Text style={{ fontSize: 14 }}>{handoverLoading ? '⏳' : '📋'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.darkToggle, { backgroundColor: C.bg3, borderColor: C.border }]}
            onPress={toggleDark}
            activeOpacity={0.7}
            accessibilityLabel="Toggle theme"
          >
            <Text style={[styles.darkToggleIcon, { color: C.primary, fontSize: 16 }]}>{darkMode ? '☀' : '☾'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* SLA Breach Banner */}
      {slaBreaches.length > 0 && (
        <View style={[
          styles.slaBanner,
          {
            backgroundColor: darkMode ? 'rgba(220,80,60,.15)' : 'rgba(239,68,68,.08)',
            borderBottomColor: darkMode ? 'rgba(220,80,60,.3)' : 'rgba(239,68,68,.2)',
          },
        ]}>
          <Text style={[styles.slaText, { color: C.red }]}>
            {slaBreaches.length} SLA breach{slaBreaches.length > 1 ? 'es' : ''} — High priority tickets overdue
          </Text>
        </View>
      )}

      {/* Filter tabs */}
      <View style={[styles.tabsWrap, { backgroundColor: C.bg2, borderBottomColor: C.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {FILTERS.map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.tab, filter === f && { borderBottomColor: C.primary, borderBottomWidth: 2 }]}
              onPress={() => setFilter(f)}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.tabText,
                { color: filter === f ? C.primary : C.dim },
                filter === f && styles.tabTextActive,
              ]}>
                {f}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Ticket list */}
      <FlatList
        data={filtered}
        keyExtractor={t => t.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TicketCard
            ticket={item}
            now={now}
            C={C}
            darkMode={darkMode}
            onPress={() => navigation?.navigate('TicketDetail', { ticketId: item.id, hotelId: HOTEL_ID })}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(16,185,129,0.15)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#10B981', fontSize: 18, fontWeight: '800' }}>{'✓'}</Text>
            </View>
            <Text style={[styles.emptyTitle, { color: C.text }]}>All caught up!</Text>
            <Text style={[styles.emptyText, { color: C.dim }]}>No tickets in this category</Text>
          </View>
        }
      />

      {/* ── Shift Handover Modal ── */}
      {showHandover && handoverBrief && (
        <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: C.bg2, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, maxHeight: '80%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.text }}>📋 Shift Handover Brief</Text>
              <TouchableOpacity onPress={() => setShowHandover(false)}>
                <Text style={{ fontSize: 20, color: C.dim }}>✕</Text>
              </TouchableOpacity>
            </View>
            {handoverBrief.stats && (
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                {[
                  { label: 'Open', value: handoverBrief.stats.open_tickets, color: '#EF4444' },
                  { label: 'Resolved', value: handoverBrief.stats.resolved, color: '#10B981' },
                  { label: 'Orders', value: handoverBrief.stats.active_orders, color: '#D97706' },
                ].map(stat => (
                  <View key={stat.label} style={{ backgroundColor: stat.color + '18', borderRadius: 8, padding: '6px 12px', flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: stat.color }}>{stat.value}</Text>
                    <Text style={{ fontSize: 11, color: stat.color }}>{stat.label}</Text>
                  </View>
                ))}
              </View>
            )}
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={{ fontSize: 13, color: C.text, lineHeight: 22 }}>{handoverBrief.brief}</Text>
              {handoverBrief.stats?.watch_rooms?.length > 0 && (
                <View style={{ marginTop: 12, padding: 10, backgroundColor: '#EF444418', borderRadius: 8 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#EF4444', marginBottom: 4 }}>⚠ WATCH ROOMS</Text>
                  <Text style={{ fontSize: 12, color: C.text }}>{handoverBrief.stats.watch_rooms.join(', ')}</Text>
                </View>
              )}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setShowHandover(false)}
              style={{ marginTop: 16, backgroundColor: C.primary, borderRadius: 10, padding: 12, alignItems: 'center' }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>Got it — Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  )
}

function TicketCard({ ticket, now, C, darkMode, onPress }) {
  const created  = ticket.created_at?.toMillis?.() || Date.now()
  const ageMin   = Math.floor((now - created) / 60000)
  const ageText  = ageMin < 60 ? `${ageMin} min ago` : `${Math.floor(ageMin / 60)}h ago`
  const isHigh   = ticket.priority === 'high'

  const tType = ticket.type || ticket.issue_type || 'other'
  const typeColor = {
    housekeeping:    C.primary,
    maintenance:     C.amber,
    room_dining:     C.gold,
    complaint:       C.red,
    amenity_request: C.primary,
    emergency:       C.red,
  }[tType] || C.dim

  const priorityStyle = {
    critical: { bg: darkMode ? 'rgba(220,38,38,.25)'   : 'rgba(220,38,38,.15)', text: C.red   },
    high:     { bg: darkMode ? 'rgba(224,80,80,.18)'   : 'rgba(239,68,68,.1)',  text: C.red   },
    medium:   { bg: darkMode ? 'rgba(201,149,108,.18)' : 'rgba(245,158,11,.1)', text: C.amber },
    low:      { bg: darkMode ? 'rgba(167,139,250,.12)' : 'rgba(124,58,237,.1)', text: C.primary  },
  }[ticket.priority] || { bg: C.bg3, text: C.dim }

  const statusStyle = {
    open:        { bg: darkMode ? 'rgba(167,139,250,.12)' : 'rgba(124,58,237,.1)', text: C.primary  },
    in_progress: { bg: darkMode ? 'rgba(201,149,108,.15)' : 'rgba(245,158,11,.1)', text: C.amber },
    escalated:   { bg: darkMode ? 'rgba(224,80,80,.18)'   : 'rgba(239,68,68,.1)',  text: C.red   },
    resolved:    { bg: C.bg3, text: C.dim },
    closed:      { bg: C.bg3, text: C.dim },
  }[ticket.status] || { bg: C.bg3, text: C.dim }

  return (
    <TouchableOpacity
      style={[
        styles.card,
        { backgroundColor: C.bg2, borderColor: C.border, shadowColor: C.shadow },
        isHigh && { borderLeftWidth: 3, borderLeftColor: C.red },
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      {/* Row 1: room number + age */}
      <View style={styles.cardRow}>
        <Text style={[styles.cardRoom, { color: C.text }]}>Room {ticket.room_number || ticket.room_id || '?'}</Text>
        <Text style={[styles.cardAge, { color: C.dim }]}>{ageText}</Text>
      </View>

      {/* Row 2: type icon/label + priority badge */}
      <View style={styles.cardRow}>
        <Text style={[styles.cardType, { color: typeColor }]}>
          {ICONS[tType] || 'GN'} {tType.replace(/_/g, ' ')}
        </Text>
        {ticket.priority && (
          <View style={[styles.prioBadge, { backgroundColor: priorityStyle.bg }]}>
            <Text style={[styles.prioBadgeText, { color: priorityStyle.text }]}>
              {ticket.priority.toUpperCase()}
            </Text>
          </View>
        )}
      </View>

      {/* Description */}
      {!!ticket.description && (
        <Text style={[styles.cardDesc, { color: C.dim }]} numberOfLines={2}>
          {ticket.description}
        </Text>
      )}

      {/* Footer: status badge + action buttons */}
      <View style={styles.cardFooter}>
        <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
          <Text style={[styles.statusText, { color: statusStyle.text }]}>
            {(ticket.status || 'open').replace(/_/g, ' ')}
          </Text>
        </View>
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={[styles.ghostBtn, { borderColor: C.border }]}
            onPress={onPress}
            activeOpacity={0.7}
          >
            <Text style={[styles.ghostBtnText, { color: C.dim }]}>Notes</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: C.primary }]}
            onPress={onPress}
            activeOpacity={0.75}
          >
            <Text style={styles.actionBtnText}>
              {ticket.status === 'open' ? 'Start →' : ticket.status === 'in_progress' ? 'Done ✓' : 'View →'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  container:      { flex: 1 },

  // Header
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 52, paddingBottom: 14, borderBottomWidth: 1 },
  headerTitle:    { fontSize: 18, fontWeight: '700' },
  headerSub:      { fontSize: 11, marginTop: 2 },
  headerRight:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countBadge:     { minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  countBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  darkToggle:     { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  darkToggleIcon: { fontSize: 9, fontWeight: '700' },

  // SLA Banner
  slaBanner:      { padding: 10, paddingHorizontal: 16, borderBottomWidth: 1 },
  slaText:        { fontSize: 12, fontWeight: '600' },

  // Filter tabs
  tabsWrap:       { borderBottomWidth: 1 },
  tabs:           { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 0, gap: 4 },
  tab:            { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText:        { fontSize: 13, fontWeight: '600' },
  tabTextActive:  { fontWeight: '700' },

  // List
  list:           { padding: 12, gap: 10 },

  // Card
  card:           { borderRadius: 14, borderWidth: 1, padding: 14, gap: 9, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 4, elevation: 2 },
  cardRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardRoom:       { fontSize: 15, fontWeight: '700' },
  cardAge:        { fontSize: 11 },
  cardType:       { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  cardDesc:       { fontSize: 12, lineHeight: 18 },
  cardFooter:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  cardActions:    { flexDirection: 'row', alignItems: 'center', gap: 6 },

  prioBadge:      { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  prioBadgeText:  { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },

  statusBadge:    { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6 },
  statusText:     { fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },

  ghostBtn:       { borderWidth: 1, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 },
  ghostBtnText:   { fontSize: 11, fontWeight: '600' },
  actionBtn:      { borderRadius: 7, paddingHorizontal: 12, paddingVertical: 5 },
  actionBtnText:  { color: '#fff', fontSize: 11, fontWeight: '700' },

  // Empty state
  empty:          { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 8 },
  emptyIcon:      { fontSize: 36 },
  emptyTitle:     { fontSize: 16, fontWeight: '700' },
  emptyText:      { fontSize: 13 },
})
