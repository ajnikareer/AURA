/**
 * Firestore real-time hooks for the admin dashboard.
 * All hooks auto-unsubscribe on unmount.
 */
import { useState, useEffect } from 'react'
import {
  collection, query, where, orderBy, limit,
  onSnapshot, doc
} from 'firebase/firestore'
import { db } from '../lib/firebase'

export function useTickets(hotelId, status = 'open') {
  const [tickets, setTickets] = useState([])
  useEffect(() => {
    if (!hotelId) return
    const q = query(
      collection(db, 'hotels', hotelId, 'tickets'),
      where('status', '==', status),
      orderBy('created_at', 'desc'),
      limit(50)
    )
    return onSnapshot(q, snap =>
      setTickets(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [hotelId, status])
  return tickets
}

export function useRooms(hotelId) {
  const [rooms, setRooms] = useState([])
  useEffect(() => {
    if (!hotelId) return
    return onSnapshot(
      collection(db, 'hotels', hotelId, 'rooms'),
      snap => setRooms(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [hotelId])
  return rooms
}

export function useOrders(hotelId) {
  const [orders, setOrders] = useState([])
  useEffect(() => {
    if (!hotelId) return
    const q = query(
      collection(db, 'hotels', hotelId, 'orders'),
      where('status', 'in', ['received', 'preparing', 'ready', 'on_the_way', 'delivering']),
      orderBy('created_at', 'desc'),
      limit(20)
    )
    return onSnapshot(q, snap =>
      setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [hotelId])
  return orders
}

export function useHotelConfig(hotelId) {
  const [config, setConfig] = useState(null)
  useEffect(() => {
    if (!hotelId) return
    return onSnapshot(doc(db, 'hotels', hotelId), snap => {
      if (snap.exists()) setConfig({ id: snap.id, ...snap.data() })
    })
  }, [hotelId])
  return config
}

export function useMenu(hotelId) {
  const [items, setItems] = useState([])
  useEffect(() => {
    if (!hotelId) return
    return onSnapshot(
      collection(db, 'hotels', hotelId, 'menu'),
      snap => setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [hotelId])
  return items
}
