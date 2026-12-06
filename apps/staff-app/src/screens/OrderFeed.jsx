/**
 * OrderFeed — real-time room service order queue for F&B staff.
 * Shows all active orders with live status updates via Firestore onSnapshot.
 * Staff can advance each order through its lifecycle with one tap.
 */
import React, { useEffect, useState } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  StatusBar, ScrollView,
} from 'react-native'
import {
  collection, onSnapshot, doc, updateDoc, serverTimestamp, query, where, getDocs,
} from 'firebase/firestore'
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

const STATUS_ABBR = {
  received:   'RX',
  preparing:  'PR',
  ready:      'RD',
  delivering: 'DL',
  delivered:  'DN',
  cancelled:  'CN',
}

const STATUS_LABELS = {
  received:   'Received',
  preparing:  'Preparing',
  ready:      'Ready',
  delivering: 'Delivering',
  delivered:  'Delivered',
  cancelled:  'Cancelled',
}

const DIETARY_BADGES = {
  jain:              { label: 'Jain',        color: '#4CAF50' },
  no_onion_no_garlic:{ label: 'No Onion/G',  color: '#66BB6A' },
  vegan:             { label: 'Vegan',       color: '#8BC34A' },
  vegetarian:        { label: 'Veg',         color: '#66BB6A' },
  gluten_free:       { label: 'GF',          color: '#FFA726' },
  nut_free:          { label: 'Nut-Free',    color: '#FF7043' },
  halal:             { label: 'Halal',       color: '#42A5F5' },
  low_spice:         { label: 'Low Spice',   color: '#AB47BC' },
  dairy_free:        { label: 'Dairy-Free',  color: '#26C6DA' },
}

// Status transitions for action buttons
const NEXT_STATUS = {
  received:   { label: 'Start Preparing', next: 'preparing'  },
  preparing:  { label: 'Mark Ready',      next: 'ready'      },
  ready:      { label: 'Out for Delivery',next: 'delivering' },
  delivering: { label: 'Mark Delivered',  next: 'delivered'  },
}

const FILTERS = ['All', 'Active', 'Ready to Deliver']
const ACTIVE_STATUSES = ['received', 'preparing']

export default function OrderFeed({ navigation, darkMode, toggleDark, staffName }) {
  const [orders, setOrders] = useState([])
  const [now, setNow]       = useState(Date.now())
  const [filter, setFilter] = useState('All')

  const C = darkMode ? DARK : LIGHT

  // Real-time listener
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'orders'),
      snap => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        list.sort((a, b) => (b.created_at?.toMillis?.() || 0) - (a.created_at?.toMillis?.() || 0))
        setOrders(list)
      }
    )
    return unsub
  }, [])

  // Refresh elapsed time every 30s
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  const filtered = orders.filter(o => {
    if (filter === 'Active')           return ACTIVE_STATUSES.includes(o.status)
    if (filter === 'Ready to Deliver') return ['ready', 'delivering', 'on_the_way'].includes(o.status)
    // "All" tab — hide completed/cancelled
    return !['delivered', 'cancelled'].includes(o.status)
  })

  const handleAdvance = async (orderId, newStatus) => {
    await updateDoc(doc(db, 'hotels', HOTEL_ID, 'orders', orderId), {
      status: newStatus,
      updated_at: serverTimestamp(),
    })
    try {
      const tq = query(collection(db, 'hotels', HOTEL_ID, 'tickets'), where('order_id', '==', orderId))
      const tSnap = await getDocs(tq)
      const tStatus = ['ready', 'delivering', 'on_the_way', 'delivered'].includes(newStatus) ? 'resolved' : 'in_progress'
      for (const tDoc of tSnap.docs) {
        const upd = { status: tStatus, updated_at: serverTimestamp() }
        if (tStatus === 'resolved') upd.resolved_at = serverTimestamp()
        await updateDoc(tDoc.ref, upd)
        const sid = tDoc.data()?.assigned_staff_id
        if (tStatus === 'resolved' && sid) {
          try {
            const remaining = await getDocs(
              query(
                collection(db, 'hotels', HOTEL_ID, 'tickets'),
                where('assigned_staff_id', '==', sid),
                where('status', 'in', ['open', 'in_progress', 'escalated'])
              )
            )
            if (remaining.empty) {
              await updateDoc(doc(db, 'hotels', HOTEL_ID, 'staff', sid), { status: 'available' })
            }
          } catch {}
        }
      }
    } catch {}
  }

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
              <linearGradient id="auraGradStaffO" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6D28D9" />
                <stop offset="55%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="10" fill="url(#auraGradStaffO)" />
            <path d="M11 26L18 10L25 26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.5 21H22.5" stroke="#EDE9FE" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="7.2" r="1.6" fill="#FDE68A" />
          </svg>
          <View>
            <Text style={[styles.headerTitle, { color: darkMode ? '#F8FAFC' : '#000000' }]}>AURA Staff</Text>
            <Text style={[styles.headerSub, { color: C.dim }]}>Room Service · The Leela Palace</Text>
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
          <View style={[styles.countBadge, { backgroundColor: C.primary }]}>
            <Text style={styles.countBadgeText}>{filtered.length}</Text>
          </View>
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

      {/* Order list */}
      <FlatList
        data={filtered}
        keyExtractor={o => o.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <OrderCard order={item} now={now} C={C} darkMode={darkMode} onAdvance={handleAdvance} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(16,185,129,0.15)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#10B981', fontSize: 18, fontWeight: '800' }}>{'✓'}</Text>
            </View>
            <Text style={[styles.emptyTitle, { color: C.text }]}>All caught up!</Text>
            <Text style={[styles.emptyText, { color: C.dim }]}>No orders in this category</Text>
          </View>
        }
      />
    </View>
  )
}

function OrderCard({ order, now, C, darkMode, onAdvance }) {
  const created = order.created_at?.toMillis?.() || Date.now()
  const ageMin  = Math.floor((now - created) / 60000)
  const ageText = ageMin < 60
    ? `${ageMin}m`
    : `${Math.floor(ageMin / 60)}h ${ageMin % 60}m`
  const isLate  = ageMin > 25

  const action = NEXT_STATUS[order.status]

  const statusBg = {
    received:   darkMode ? 'rgba(167,139,250,.12)'  : 'rgba(124,58,237,.1)',
    preparing:  darkMode ? 'rgba(201,149,108,.15)' : 'rgba(245,158,11,.1)',
    ready:      darkMode ? 'rgba(167,139,250,.15)'  : 'rgba(124,58,237,.12)',
    delivering: darkMode ? 'rgba(201,149,108,.15)' : 'rgba(245,158,11,.1)',
  }[order.status] || C.bg3

  const statusTextColor = {
    received:   C.primary,
    preparing:  C.amber,
    ready:      C.primary,
    delivering: C.amber,
  }[order.status] || C.dim

  return (
    <View style={[styles.card, { backgroundColor: C.bg2, borderColor: C.border, shadowColor: C.shadow }]}>
      {/* Row 1: room number + status badge */}
      <View style={styles.cardHeader}>
        <View>
          <Text style={[styles.roomNum, { color: C.text }]}>Room {order.room_number || order.room_id || '?'}</Text>
          {order.guest_name ? (
            <Text style={[styles.guestName, { color: C.dim }]}>{order.guest_name}</Text>
          ) : null}
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
          <Text style={[styles.statusText, { color: statusTextColor }]}>
            {STATUS_ABBR[order.status] || 'GN'}{' '}
            {STATUS_LABELS[order.status] || order.status}
          </Text>
        </View>
      </View>

      {/* Dietary badges */}
      {Array.isArray(order.dietary_flags) && order.dietary_flags.length > 0 && (
        <View style={styles.dietRow}>
          {order.dietary_flags.map((flag, i) => {
            const badge = DIETARY_BADGES[flag] || { label: flag, color: C.dim }
            return (
              <View key={i} style={[styles.dietBadge, { borderColor: badge.color + '55' }]}>
                <Text style={[styles.dietText, { color: badge.color }]}>{badge.label}</Text>
              </View>
            )
          })}
        </View>
      )}

      {/* Order items */}
      {Array.isArray(order.items) && order.items.length > 0 && (
        <View style={styles.items}>
          {order.items.map((item, i) => {
            const qty = item.quantity || item.qty || 1
            return (
              <Text key={i} style={[styles.itemText, { color: C.dim }]}>
                {item.name}{qty > 1 ? ` × ${qty}` : ''}
              </Text>
            )
          })}
        </View>
      )}

      {/* Footer: elapsed time + action button */}
      <View style={styles.cardFooter}>
        <Text style={[styles.ageText, { color: isLate ? C.red : C.dim }, isLate && styles.ageTextLate]}>
          {ageText}{isLate ? ' -- Late!' : ''}
        </Text>
        {action && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: C.primary }]}
            onPress={() => onAdvance(order.id, action.next)}
            activeOpacity={0.75}
          >
            <Text style={styles.actionBtnText}>{action.label}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container:      { flex: 1 },

  // Header
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 52, paddingBottom: 14, borderBottomWidth: 1 },
  headerTitle:    { fontSize: 18, fontWeight: '700' },
  headerSub:      { fontSize: 11, marginTop: 2 },
  headerRight:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countBadge:     { minWidth: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  countBadgeText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  darkToggle:     { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  darkToggleIcon: { fontSize: 9, fontWeight: '700' },

  // Filter tabs
  tabsWrap:       { borderBottomWidth: 1 },
  tabs:           { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 0, gap: 4 },
  tab:            { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText:        { fontSize: 13, fontWeight: '600' },
  tabTextActive:  { fontWeight: '700' },

  // List
  list:           { padding: 12, gap: 10 },

  // Card
  card:           { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 4, elevation: 2 },
  cardHeader:     { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  roomNum:        { fontSize: 17, fontWeight: '800' },
  guestName:      { fontSize: 11, marginTop: 2 },

  statusBadge:    { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  statusText:     { fontSize: 11, fontWeight: '700' },

  // Dietary
  dietRow:        { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dietBadge:      { borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  dietText:       { fontSize: 10, fontWeight: '700' },

  // Items
  items:          { gap: 3, paddingLeft: 2 },
  itemText:       { fontSize: 12, lineHeight: 20 },

  // Footer
  cardFooter:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  ageText:        { fontSize: 11 },
  ageTextLate:    { fontWeight: '700' },
  actionBtn:      { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  actionBtnText:  { color: '#fff', fontSize: 12, fontWeight: '700' },

  // Empty state
  empty:          { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 8 },
  emptyIcon:      { fontSize: 36 },
  emptyTitle:     { fontSize: 16, fontWeight: '700' },
  emptyText:      { fontSize: 13 },
})
