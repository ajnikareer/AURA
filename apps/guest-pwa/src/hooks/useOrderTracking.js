/**
 * useOrderTracking — subscribes to Firestore order doc and pushes
 * live status updates as `tracking` content to DynamicContentZone.
 *
 * @param {string}   hotelId        - Firestore hotel document ID
 * @param {string}   orderId        - Firestore order document ID
 * @param {Function} onStatusChange - called with { type: 'tracking', status, eta, orderId }
 */
import { useState, useEffect } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

const STATUS_MAP = {
  received:   0,
  preparing:  1,
  ready:      2,
  delivering: 2,
  on_the_way: 2,
  delivered:  3,
}

export function useOrderTracking({ hotelId, orderId, onStatusChange }) {
  const [status, setStatus] = useState(null)
  const [eta, setEta]       = useState(null)

  useEffect(() => {
    if (!hotelId || !orderId) return

    const ref  = doc(db, 'hotels', hotelId, 'orders', orderId)
    const unsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) return

      const data      = snap.data()
      const stepIndex = STATUS_MAP[data.status] ?? 0
      const orderEta  = data.eta ?? data.eta_minutes ?? null

      setStatus(stepIndex)
      setEta(orderEta)

      onStatusChange({ type: 'tracking', status: stepIndex, eta: orderEta, orderId })
    })

    return unsub
  }, [hotelId, orderId, onStatusChange])

  return { status, eta }
}
