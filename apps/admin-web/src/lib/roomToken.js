/**
 * Mints a signed Room JWT via POST /api/auth/room-token so QR codes
 * enforce cryptographic room isolation (?token=<JWT>).
 */
const BACKEND_URL = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'
const QR_SECRET   = import.meta.env.VITE_QR_SECRET   || 'aura-demo-qr-secret'

export async function mintSignedGuestUrl(guestBase, hotelId, roomNumber) {
  const fallback = `${guestBase}?hotel=${encodeURIComponent(hotelId)}&room=${encodeURIComponent(roomNumber)}`
  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/room-token`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        hotel_id:  hotelId,
        room_id:   String(roomNumber),
        qr_secret: QR_SECRET,
      }),
    })
    if (!res.ok) return { url: fallback, signed: false }
    const data = await res.json()
    if (!data?.token) return { url: fallback, signed: false }
    return {
      url:    `${guestBase}?token=${encodeURIComponent(data.token)}`,
      signed: true,
    }
  } catch {
    return { url: fallback, signed: false }
  }
}
