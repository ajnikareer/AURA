import React, { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native'
import { doc, onSnapshot, updateDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore'
import { db } from '../lib/firebase'

const C = { bg:'#0D0A1A', bg2:'rgba(20,15,40,0.85)', bg3:'rgba(30,22,55,0.6)', primary:'#A78BFA', gold:'#C9956C', text:'#E8E0FF', dim:'#9B8EC4', border:'rgba(90,70,140,0.4)' }

export default function TicketDetail({ route, navigation }) {
  const { ticketId, hotelId } = route?.params || {}
  const [ticket, setTicket] = useState(null)

  useEffect(() => {
    if (!ticketId || !hotelId) return
    return onSnapshot(
      doc(db, 'hotels', hotelId, 'tickets', ticketId),
      snap => setTicket({ id: snap.id, ...snap.data() })
    )
  }, [ticketId, hotelId])

  const accept = async () => {
    await updateDoc(doc(db, 'hotels', hotelId, 'tickets', ticketId), { status: 'in_progress' })
    Alert.alert('Accepted', 'Ticket marked as in progress.')
    navigation?.goBack()
  }

  const escalate = async () => {
    await updateDoc(doc(db, 'hotels', hotelId, 'tickets', ticketId), { status: 'escalated', priority: 'high' })
    Alert.alert('Escalated', 'Ticket escalated to manager.')
    navigation?.goBack()
  }

  const resolve = async () => {
    await updateDoc(doc(db, 'hotels', hotelId, 'tickets', ticketId), {
      status: 'resolved',
      resolved_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })
    if (ticket?.assigned_staff_id) {
      try {
        const sid = ticket.assigned_staff_id
        const remaining = await getDocs(
          query(
            collection(db, 'hotels', hotelId, 'tickets'),
            where('assigned_staff_id', '==', sid),
            where('status', 'in', ['open', 'in_progress', 'escalated'])
          )
        )
        const hasOtherActive = remaining.docs.some(d => d.id !== ticketId)
        if (!hasOtherActive) {
          await updateDoc(doc(db, 'hotels', hotelId, 'staff', sid), { status: 'available' })
        }
      } catch {}
    }
    navigation?.goBack()
  }

  if (!ticket) return <View style={s.loading}><Text style={{ color: C.dim }}>Loading…</Text></View>

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      {/* Header */}
      <TouchableOpacity style={s.back} onPress={() => navigation?.goBack()}>
        <Text style={s.backText}>‹ Back</Text>
      </TouchableOpacity>

      <View style={s.titleRow}>
        <Text style={s.type}>{(ticket.type || ticket.issue_type || 'other').replace('_', ' ').toUpperCase()}</Text>
        <Text style={[s.prio, (ticket.priority === 'high' || ticket.priority === 'critical') ? s.prioH : ticket.priority === 'medium' ? s.prioM : s.prioL]}>
          {ticket.priority}
        </Text>
      </View>

      <Text style={s.room}>Room {ticket.room_number}</Text>

      <View style={s.section}>
        <Text style={s.sectionLabel}>DESCRIPTION</Text>
        <Text style={s.desc}>{ticket.description}</Text>
      </View>

      {ticket.items && (
        <View style={s.section}>
          <Text style={s.sectionLabel}>ORDER ITEMS</Text>
          {ticket.items.map((item, i) => (
            <View key={i} style={s.itemRow}>
              <Text style={s.itemName}>{item.name}</Text>
              <Text style={s.itemQty}>×{item.quantity}</Text>
              <Text style={s.itemPrice}>₹{item.price * item.quantity}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={s.section}>
        <Text style={s.sectionLabel}>STATUS</Text>
        <Text style={s.status}>{ticket.status?.replace('_', ' ')}</Text>
      </View>

      {/* Action buttons */}
      <View style={s.actions}>
        {ticket.status === 'open' && (
          <TouchableOpacity style={s.btnAccept} onPress={accept}>
            <Text style={s.btnText}>Accept</Text>
          </TouchableOpacity>
        )}
        {ticket.status === 'in_progress' && (
          <TouchableOpacity style={s.btnResolve} onPress={resolve}>
            <Text style={s.btnText}>Mark Resolved</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={s.btnEscalate} onPress={escalate}>
          <Text style={s.btnEscText}>Escalate</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  content:   { padding: 20, paddingTop: 52 },
  loading:   { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  back:      { marginBottom: 16 },
  backText:  { color: C.primary, fontSize: 15, fontWeight: '600' },
  titleRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  type:      { fontSize: 11, fontWeight: '800', letterSpacing: 1.5, color: C.dim },
  prio:      { fontSize: 10, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
  prioH:     { backgroundColor: 'rgba(220,80,60,.15)', color: '#E06050' },
  prioM:     { backgroundColor: 'rgba(201,149,108,.15)', color: C.gold },
  prioL:     { backgroundColor: 'rgba(167,139,250,.1)', color: C.primary },
  room:      { fontSize: 24, fontWeight: '700', color: C.text, marginBottom: 20 },
  section:   { backgroundColor: C.bg2, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 14, marginBottom: 12 },
  sectionLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 1.5, color: C.dim, marginBottom: 8, textTransform: 'uppercase' },
  desc:      { fontSize: 14, color: C.text, lineHeight: 22 },
  status:    { fontSize: 14, color: C.primary, fontWeight: '600', textTransform: 'capitalize' },
  itemRow:   { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: C.border },
  itemName:  { flex: 1, color: C.text, fontSize: 13 },
  itemQty:   { color: C.dim, fontSize: 12, marginRight: 10 },
  itemPrice: { color: C.gold, fontSize: 13, fontWeight: '700' },
  actions:   { gap: 10, marginTop: 10 },
  btnAccept: { backgroundColor: 'rgba(167,139,250,.15)', borderWidth: 1, borderColor: C.primary, borderRadius: 12, padding: 14, alignItems: 'center' },
  btnResolve:{ backgroundColor: 'rgba(167,139,250,.2)', borderWidth: 1, borderColor: C.primary, borderRadius: 12, padding: 14, alignItems: 'center' },
  btnEscalate:{ backgroundColor: 'rgba(201,149,108,.1)', borderWidth: 1, borderColor: C.gold, borderRadius: 12, padding: 14, alignItems: 'center' },
  btnText:   { color: C.primary, fontSize: 14, fontWeight: '700' },
  btnEscText:{ color: C.gold, fontSize: 14, fontWeight: '700' },
})
