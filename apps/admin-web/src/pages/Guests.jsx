import React, { useState, useEffect } from 'react'
import { collection, doc, getDocs, onSnapshot, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { mintSignedGuestUrl } from '../lib/roomToken'
import s from './Guests.module.css'

const HOTEL_ID    = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const GUEST_BASE  = import.meta.env.VITE_GUEST_PWA_URL || 'https://aura-guest.web.app'
const BACKEND_URL = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_BACKEND_URL || 'https://aura-backend-us-sem5hyzlrq-uc.a.run.app'

const SENTIMENT_STYLES = {
  Positive:   { bg: 'rgba(16,185,129,.15)',  color: '#10B981', label: '😊 Positive' },
  Neutral:    { bg: 'rgba(100,116,139,.15)', color: '#64748B', label: '😐 Neutral'  },
  Frustrated: { bg: 'rgba(239,68,68,.15)',   color: '#EF4444', label: '😤 Frustrated' },
}

function SentimentBadge({ sentiment }) {
  if (!sentiment) return null
  const st = SENTIMENT_STYLES[sentiment] || SENTIMENT_STYLES.Neutral
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
      background: st.bg, color: st.color, border: `1px solid ${st.color}40`,
      whiteSpace: 'nowrap',
    }}>
      {st.label}
    </span>
  )
}

const OCCASIONS = ['None', 'Anniversary', 'Birthday', 'Honeymoon', 'Business Trip', 'Family Vacation', 'Other']
const DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'Jain', 'Gluten-Free', 'Halal', 'No Onion/Garlic']

const EMPTY_FORM = {
  guest_name:    '',
  check_in:      '',
  check_out:     '',
  occasion:      'None',
  dietary_prefs: [],
  notes:         '',
}

export default function Guests() {
  const [rooms, setRooms]           = useState([])
  const [selected, setSelected]     = useState(null)   // room id
  const [form, setForm]             = useState(EMPTY_FORM)
  const [saving, setSaving]         = useState(false)
  const [showQR, setShowQR]         = useState(false)
  const [msg, setMsg]               = useState('')
  const [sessions, setSessions]     = useState([])
  const [analyzing, setAnalyzing]   = useState(false)

  useEffect(() => {
    return onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'rooms'),
      snap => setRooms(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  const selectedRoom = rooms.find(r => r.id === selected)

  async function selectRoom(room) {
    setSelected(room.id)
    setShowQR(false)
    setMsg('')
    setSessions([])
    if (room.status === 'occupied') {
      setForm({
        guest_name:    room.guest_name    || '',
        check_in:      room.check_in      || '',
        check_out:     room.check_out     || '',
        occasion:      room.occasion      || 'None',
        dietary_prefs: room.dietary_prefs || [],
        notes:         room.notes         || '',
      })
    } else {
      setForm(EMPTY_FORM)
    }
    const sessionsSnap = await getDocs(
      collection(db, 'hotels', HOTEL_ID, 'rooms', room.id, 'sessions')
    )
    const sess = sessionsSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => new Date(b.checked_in_at) - new Date(a.checked_in_at))
    setSessions(sess)
  }

  function toggleDiet(opt) {
    setForm(f => ({
      ...f,
      dietary_prefs: f.dietary_prefs.includes(opt)
        ? f.dietary_prefs.filter(x => x !== opt)
        : [...f.dietary_prefs, opt],
    }))
  }

  async function handleCheckIn() {
    if (!selected || !form.guest_name.trim()) { setMsg('Please enter a guest name.'); return }
    setSaving(true)
    try {
      await setDoc(doc(db, 'hotels', HOTEL_ID, 'rooms', selected), {
        status:        'occupied',
        guest_name:    form.guest_name.trim(),
        occasion:      form.occasion,
        dietary_prefs: form.dietary_prefs,
        notes:         form.notes,
        check_in:      form.check_in,
        check_out:     form.check_out,
      }, { merge: true })
      setMsg('Guest checked in successfully.')
    } catch (e) {
      setMsg('Error: ' + e.message)
    }
    setSaving(false)
  }

  async function analyzeSentiment(roomId, sessionId) {
    setAnalyzing(true)
    try {
      const res = await fetch(`${BACKEND_URL}/api/guest/session-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hotel_id: HOTEL_ID, room_id: roomId, session_id: sessionId || null }),
      })
      const data = await res.json()
      // Refresh sessions list to show new sentiment
      const sessionsSnap = await getDocs(collection(db, 'hotels', HOTEL_ID, 'rooms', roomId, 'sessions'))
      const sess = sessionsSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.checked_in_at) - new Date(a.checked_in_at))
      setSessions(sess)
      if (data.sentiment === 'Frustrated') {
        setMsg(`⚠ Frustrated guest detected: ${data.summary}`)
      } else {
        setMsg(`Sentiment: ${data.sentiment} — ${data.summary}`)
      }
    } catch (e) {
      setMsg('Sentiment analysis failed: ' + e.message)
    }
    setAnalyzing(false)
  }

  async function handleCheckOut() {
    if (!selected) return
    setSaving(true)
    try {
      await updateDoc(doc(db, 'hotels', HOTEL_ID, 'rooms', selected), {
        status:        'available',
        guest_name:    '',
        occasion:      '',
        dietary_prefs: [],
        notes:         '',
        check_in:      '',
        check_out:     '',
      })
      setForm(EMPTY_FORM)
      setShowQR(false)
      setMsg('Room checked out.')
    } catch (e) {
      setMsg('Error: ' + e.message)
    }
    setSaving(false)
  }

  const [signedGuestUrl, setSignedGuestUrl] = useState('')
  const [qrSigned, setQrSigned]             = useState(false)

  useEffect(() => {
    if (!showQR || !selected) return
    let cancelled = false
    setSignedGuestUrl(`${GUEST_BASE}?hotel=${encodeURIComponent(HOTEL_ID)}&room=${encodeURIComponent(selected)}`)
    setQrSigned(false)
    mintSignedGuestUrl(GUEST_BASE, HOTEL_ID, selected).then(({ url, signed }) => {
      if (!cancelled) {
        setSignedGuestUrl(url)
        setQrSigned(signed)
      }
    })
    return () => { cancelled = true }
  }, [showQR, selected])

  const guestUrl = signedGuestUrl || (selected
    ? `${GUEST_BASE}?hotel=${encodeURIComponent(HOTEL_ID)}&room=${encodeURIComponent(selected)}`
    : '')
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(guestUrl)}`

  const occupied  = rooms.filter(r => r.status === 'occupied').length
  const available = rooms.filter(r => r.status === 'available').length

  return (
    <div className={s.page}>
      {/* Header */}
      <div className={s.pageHeader}>
        <h1>Guests</h1>
        <div className={s.stats}>
          <span className={s.statPill + ' ' + s.pillOcc}>{occupied} Occupied</span>
          <span className={s.statPill + ' ' + s.pillAvail}>{available} Available</span>
        </div>
      </div>

      <div className={s.layout}>
        {/* Room Grid */}
        <div className={s.leftPanel}>
          <div className={s.card}>
            <div className={s.cardHeader}>
              <h2>Room Grid</h2>
              <span className={s.count}>{rooms.length} rooms</span>
            </div>
            <div className={s.roomGrid}>
              {rooms.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).map(r => (
                <div
                  key={r.id}
                  className={`${s.roomCell} ${s['room_' + r.status]} ${selected === r.id ? s.roomSelected : ''}`}
                  onClick={() => selectRoom(r)}
                  title={r.status === 'occupied' ? r.guest_name || 'Occupied' : r.status}
                >
                  <div className={s.roomNum}>{r.id}</div>
                  <div className={s.roomType}>{r.type?.[0]?.toUpperCase() || '—'}</div>
                  {r.status === 'occupied' && r.guest_name && (
                    <div className={s.roomGuest}>{r.guest_name.split(' ')[0]}</div>
                  )}
                </div>
              ))}
              {rooms.length === 0 && <div className={s.empty}>No rooms in Firestore yet</div>}
            </div>
            <div className={s.legend}>
              <span className={s.legendItem}><span className={`${s.ldot} ${s.ldOcc}`} />Occupied</span>
              <span className={s.legendItem}><span className={`${s.ldot} ${s.ldAvail}`} />Available</span>
              <span className={s.legendItem}><span className={`${s.ldot} ${s.ldCheck}`} />Checkout</span>
            </div>
          </div>
        </div>

        {/* Check-in Panel */}
        <div className={s.rightPanel}>
          {!selected ? (
            <div className={s.card} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
              <div className={s.empty} style={{ padding: 40 }}>Select a room to check in a guest</div>
            </div>
          ) : (
            <div className={s.card}>
              <div className={s.cardHeader}>
                <h2>Room {selected}</h2>
                <span className={`${s.statusBadge} ${s['sb_' + (selectedRoom?.status || 'available')]}`}>
                  {selectedRoom?.status || 'available'}
                </span>
              </div>

              {msg && <div className={s.msgBanner}>{msg}</div>}

              <div className={s.formGrid}>
                <div className={s.formField}>
                  <label className={s.label}>Guest Name</label>
                  <input
                    className={s.input}
                    value={form.guest_name}
                    onChange={e => setForm(f => ({ ...f, guest_name: e.target.value }))}
                    placeholder="Full name"
                  />
                </div>

                <div className={s.formField}>
                  <label className={s.label}>Occasion</label>
                  <select
                    className={s.select}
                    value={form.occasion}
                    onChange={e => setForm(f => ({ ...f, occasion: e.target.value }))}
                  >
                    {OCCASIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>

                <div className={s.formField}>
                  <label className={s.label}>Check-in Date</label>
                  <input
                    type="date"
                    className={s.input}
                    value={form.check_in}
                    onChange={e => setForm(f => ({ ...f, check_in: e.target.value }))}
                  />
                </div>

                <div className={s.formField}>
                  <label className={s.label}>Check-out Date</label>
                  <input
                    type="date"
                    className={s.input}
                    value={form.check_out}
                    onChange={e => setForm(f => ({ ...f, check_out: e.target.value }))}
                  />
                </div>
              </div>

              <div className={s.formField} style={{ marginTop: 12 }}>
                <label className={s.label}>Dietary Preferences</label>
                <div className={s.checkboxRow}>
                  {DIETARY_OPTIONS.map(opt => (
                    <label key={opt} className={s.checkLabel}>
                      <input
                        type="checkbox"
                        checked={form.dietary_prefs.includes(opt)}
                        onChange={() => toggleDiet(opt)}
                        className={s.checkbox}
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </div>

              <div className={s.formField} style={{ marginTop: 12 }}>
                <label className={s.label}>Special Notes</label>
                <textarea
                  className={s.textarea}
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Allergies, special requests, celebrations..."
                  rows={3}
                />
              </div>

              {/* Action buttons */}
              <div className={s.actions}>
                <button className={s.btnPrimary} onClick={handleCheckIn} disabled={saving}>
                  {saving ? 'Saving...' : 'Check In'}
                </button>
                <button className={s.btnSecondary} onClick={() => setShowQR(q => !q)}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{display:'inline',verticalAlign:'middle',marginRight:4}}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
                  {showQR ? 'Hide QR' : 'Generate QR'}
                </button>
                {selectedRoom?.status === 'occupied' && (
                  <button className={s.btnDanger} onClick={handleCheckOut} disabled={saving}>
                    Check Out
                  </button>
                )}
              </div>

              {/* QR Code */}
              {showQR && selected && (
                <div className={s.qrSection}>
                  <div className={s.qrBox}>
                    <img src={qrSrc} alt="Room QR" className={s.qrImg} />
                    <div className={s.qrRoom}>Room {selected} {qrSigned ? '🔒 JWT' : ''}</div>
                    <div className={s.qrUrl}>{guestUrl}</div>
                    <a href={qrSrc} download={`room-${selected}-qr.png`} className={s.qrDownload}>
                      Download QR
                    </a>
                  </div>
                </div>
              )}

              {/* Frustrated Guest Alert Banner */}
              {sessions.some(sess => sess.active && sess.sentiment === 'Frustrated') && (
                <div style={{
                  margin: '12px 0 0',
                  padding: '10px 14px',
                  background: 'rgba(239,68,68,.12)',
                  border: '1px solid rgba(239,68,68,.35)',
                  borderRadius: 10,
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                }}>
                  <span style={{ fontSize: 16 }}>⚠</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#EF4444', marginBottom: 2 }}>Frustrated Guest — Needs Attention</div>
                    <div style={{ fontSize: 11, color: 'var(--dim)' }}>
                      {sessions.find(s => s.active && s.sentiment === 'Frustrated')?.summary || 'Guest has expressed frustration'}
                    </div>
                    {sessions.find(s => s.active && s.sentiment === 'Frustrated')?.unresolved_issues?.length > 0 && (
                      <div style={{ fontSize: 10, color: '#EF4444', marginTop: 4 }}>
                        Unresolved: {sessions.find(s => s.active && s.sentiment === 'Frustrated').unresolved_issues.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Stay History */}
              {sessions.length > 0 && (
                <div className={s.stayHistory}>
                  <div className={s.historyTitle} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Stay History</span>
                    <button
                      onClick={() => analyzeSentiment(selected, sessions.find(s => s.active)?.id)}
                      disabled={analyzing}
                      style={{
                        background: 'linear-gradient(135deg,#6D28D9,#7C3AED)',
                        color: '#fff', border: 'none', borderRadius: 7,
                        padding: '4px 10px', fontSize: 10, fontWeight: 700,
                        cursor: analyzing ? 'wait' : 'pointer', opacity: analyzing ? 0.7 : 1,
                      }}
                    >
                      {analyzing ? '✦ Analyzing…' : '✦ Analyze Sentiment'}
                    </button>
                  </div>
                  {sessions.map(sess => (
                    <div key={sess.id} className={s.historyRow}>
                      <div className={s.historyGuest}>
                        <span className={s.historyName}>{sess.guest_name || 'Unknown Guest'}</span>
                        {sess.active && <span className={s.activeBadge}>Active</span>}
                        <SentimentBadge sentiment={sess.sentiment} />
                      </div>
                      <div className={s.historyDates}>
                        Checked in: {sess.checked_in_at ? new Date(sess.checked_in_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                        {sess.check_out && ` · Out: ${new Date(sess.check_out).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
                      </div>
                      {sess.summary && (
                        <div style={{ fontSize: 10, color: 'var(--dim)', marginTop: 2, fontStyle: 'italic' }}>
                          {sess.summary}
                        </div>
                      )}
                      {sess.unresolved_issues?.length > 0 && (
                        <div style={{ fontSize: 10, color: '#F59E0B', marginTop: 2 }}>
                          Unresolved: {sess.unresolved_issues.join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
