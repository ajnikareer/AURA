/**
 * TicketFeed — main screen for staff.
 * Shows real-time open tickets sorted by priority.
 * SLA breach banner appears when a high-priority ticket is > 15 min old.
 */
import React, { useEffect, useState } from 'react'
import { View, Text, FlatList, TouchableOpacity, StyleSheet, StatusBar } from 'react-native'
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

const HOTEL_ID = process.env.EXPO_PUBLIC_HOTEL_ID || 'demo-hotel'
const COLORS = { bg: '#04080F', bg2: '#080E18', teal: '#1EC8B0', gold: '#C9956C', text: '#E8EEF5', dim: '#8898AA', border: '#1A2535', red: '#E05050' }
const ICONS  = { room_dining: '🍽', housekeeping: '🧹', maintenance: '🔧', checkout: '🚪', complaint: '⚠', amenity_request: '🛎', other: '📋' }

export default function TicketFeed({ navigation }) {
  const [tickets, setTickets] = useState([])
  const [now, setNow]         = useState(Date.now())

  useEffect(() => {
    const q = query(
      collection(db, 'hotels', HOTEL_ID, 'tickets'),
      where('status', '==', 'open'),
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

  const slaBreaches = tickets.filter(t => {
    if (t.priority !== 'high') return false
    const created = t.created_at?.toMillis?.() || 0
    return (now - created) > 15 * 60 * 1000  // 15 min
  })

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoMark}><Text style={styles.logoText}>A</Text></View>
          <View>
            <Text style={styles.headerTitle}>AURA Staff</Text>
            <Text style={styles.headerSub}>{tickets.length} open tickets</Text>
          </View>
        </View>
        <View style={styles.liveDot} />
      </View>

      {/* SLA Breach Banner */}
      {slaBreaches.length > 0 && (
        <View style={styles.slaBanner}>
          <Text style={styles.slaText}>⚠ {slaBreaches.length} SLA breach{slaBreaches.length > 1 ? 'es' : ''} — High priority tickets overdue</Text>
        </View>
      )}

      {/* Ticket list */}
      <FlatList
        data={tickets}
        keyExtractor={t => t.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TicketCard
            ticket={item}
            now={now}
            onPress={() => navigation?.navigate('TicketDetail', { ticketId: item.id, hotelId: HOTEL_ID })}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>🎉 No open tickets!</Text>
          </View>
        }
      />
    </View>
  )
}

function TicketCard({ ticket, now, onPress }) {
  const created  = ticket.created_at?.toMillis?.() || Date.now()
  const ageMin   = Math.floor((now - created) / 60000)
  const ageText  = ageMin < 60 ? `${ageMin}m ago` : `${Math.floor(ageMin/60)}h ago`
  const isBreach = ticket.priority === 'high' && ageMin >= 15

  return (
    <TouchableOpacity style={[styles.card, isBreach && styles.cardBreach]} onPress={onPress} activeOpacity={0.8}>
      <Text style={styles.cardIcon}>{ICONS[ticket.type] || '📋'}</Text>
      <View style={styles.cardBody}>
        <View style={styles.cardRow}>
          <Text style={styles.cardRoom}>Room {ticket.room_number}</Text>
          <Text style={[styles.prioBadge, ticket.priority === 'high' ? styles.prioHigh : ticket.priority === 'medium' ? styles.prioMed : styles.prioLow]}>
            {ticket.priority?.toUpperCase()}
          </Text>
        </View>
        <Text style={styles.cardDesc} numberOfLines={2}>{ticket.description}</Text>
        <Text style={styles.cardAge}>{ageText}{isBreach ? ' · ⚠ SLA breach' : ''}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 52, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerLeft:{ flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoMark:  { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.teal, alignItems: 'center', justifyContent: 'center' },
  logoText:  { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerTitle:{ color: COLORS.text, fontSize: 16, fontWeight: '700' },
  headerSub: { color: COLORS.dim,  fontSize: 11, marginTop: 1 },
  liveDot:   { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.teal, shadowColor: COLORS.teal, shadowOffset:{width:0,height:0}, shadowOpacity:1, shadowRadius:4 },
  slaBanner: { backgroundColor: 'rgba(220,80,60,.15)', borderBottomWidth: 1, borderBottomColor: 'rgba(220,80,60,.3)', padding: 10, paddingHorizontal: 16 },
  slaText:   { color: '#E06050', fontSize: 12, fontWeight: '600' },
  list:      { padding: 12, gap: 8 },
  card:      { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bg2, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, gap: 10 },
  cardBreach:{ borderColor: 'rgba(201,149,108,.5)', backgroundColor: 'rgba(201,149,108,.05)' },
  cardIcon:  { fontSize: 22, width: 32, textAlign: 'center' },
  cardBody:  { flex: 1, gap: 3 },
  cardRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardRoom:  { color: COLORS.text,  fontSize: 13, fontWeight: '700' },
  cardDesc:  { color: COLORS.dim,   fontSize: 11, lineHeight: 16 },
  cardAge:   { color: '#3A4A5E',    fontSize: 10 },
  prioBadge: { fontSize: 9, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  prioHigh:  { backgroundColor: 'rgba(220,80,60,.15)',   color: '#E06050' },
  prioMed:   { backgroundColor: 'rgba(201,149,108,.15)', color: COLORS.gold },
  prioLow:   { backgroundColor: 'rgba(30,200,176,.1)',   color: COLORS.teal },
  arrow:     { color: '#3A4A5E', fontSize: 18, marginLeft: 2 },
  empty:     { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  emptyText: { color: COLORS.dim, fontSize: 16 },
})
