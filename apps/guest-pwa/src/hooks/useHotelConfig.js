/**
 * useHotelConfig — loads hotel branding & avatar config from Firestore
 * Updates CSS variables on :root so the whole app re-skins instantly.
 */
import { useState, useEffect } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

const DEFAULT_CONFIG = {
  hotelName:    'The Grand Hotel',
  roomNumber:   '101',
  avatarId:     'mira',
  avatarName:   'Mira',
  brandColor:   '#1EC8B0',
  accentColor:  '#C9956C',
  theme:        'dark',           // dark | light | auto
  logoUrl:      null,
  idlePhotoUrl: null,
  speakingGifUrl: null,
  listeningPhotoUrl: null,
}

export function useHotelConfig(hotelId) {
  const [config, setConfig] = useState(DEFAULT_CONFIG)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!hotelId) { setLoading(false); return }

    const ref = doc(db, 'hotels', hotelId)
    const unsub = onSnapshot(ref, (snap) => {
      if (snap.exists()) {
        const data = { ...DEFAULT_CONFIG, ...snap.data() }
        setConfig(data)
        // Apply brand CSS vars
        document.documentElement.style.setProperty('--brand-primary',   data.brandColor)
        document.documentElement.style.setProperty('--brand-secondary',  data.accentColor)
      }
      setLoading(false)
    }, () => setLoading(false))

    return unsub
  }, [hotelId])

  return { config, loading }
}
