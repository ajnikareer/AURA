/**
 * AURA KDS — Kitchen Display System
 * ───────────────────────────────────
 * Features:
 *  • 3-column KOT card layout with animated entry
 *  • Color-coded SLA timers: Green (0–5m) → Yellow (5–10m) → Red (>10m)
 *  • Item-level checkbox bumping + "Mark All Ready" per ticket
 *  • 86 / Out-of-Stock button → fires backend webhook → Firestore → AI refuses OOS item
 *  • Raw Payload Inspector drawer: Petpooja JSON ↔ Square JSON
 *  • Adapter switcher: Mock / Petpooja / Square
 *  • Gemini Live Voice AI: "mark order 104 ready", "86 dal makhani", "what's pending?"
 *  • Firebase Hosting target: kds
 */
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { initializeApp }           from 'firebase/app'
import { getFirestore, collection, query, where, onSnapshot, doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth'

// ── Firebase ─────────────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
}

const fbApp = initializeApp(firebaseConfig)
const db    = getFirestore(fbApp)
const auth  = getAuth(fbApp)

const _params  = new URLSearchParams(window.location.search)
const HOTEL_ID = _params.get('hotel_id') || _params.get('hotel') || import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
// VITE_BACKEND_URL must be set to the full Cloud Run HTTPS URL, e.g. https://aura-backend-xxx.run.app
// VITE_BACKEND_WS_URL is the wss:// equivalent — if not set, derived from BACKEND_URL
const BACKEND_HTTP = import.meta.env.VITE_BACKEND_URL    || window.location.origin
const BACKEND      = import.meta.env.VITE_BACKEND_WS_URL || BACKEND_HTTP.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')

// ── SLA config (minutes) ─────────────────────────────────────────────────────
const SLA_GREEN  = 5
const SLA_YELLOW = 10

function getSLAColor(createdAt) {
  if (!createdAt) return 'var(--green)'
  const ms  = Date.now() - new Date(createdAt?.toDate?.() || createdAt).getTime()
  const min = ms / 60000
  if (min > SLA_YELLOW) return 'var(--red)'
  if (min > SLA_GREEN)  return 'var(--yellow)'
  return 'var(--green)'
}

function getElapsed(createdAt) {
  if (!createdAt) return '0:00'
  const ms  = Date.now() - new Date(createdAt?.toDate?.() || createdAt).getTime()
  const m   = Math.floor(ms / 60000)
  const s   = Math.floor((ms % 60000) / 1000)
  return `${m}:${String(s).padStart(2,'0')}`
}

// ── AURA Logo ─────────────────────────────────────────────────────────────────
function AuraLogo() {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none" style={{ flexShrink: 0, borderRadius: 10, boxShadow: '0 2px 10px rgba(124,58,237,0.25)' }}>
      <defs>
        <linearGradient id="auraGradKds" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D28D9" />
          <stop offset="55%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#auraGradKds)" />
      <path d="M11 26L18 10L25 26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 21H22.5" stroke="#EDE9FE" strokeWidth="2" strokeLinecap="round" />
      <circle cx="18" cy="7.2" r="1.6" fill="#FDE68A" />
    </svg>
  )
}

// ── Adapter badge ─────────────────────────────────────────────────────────────
const ADAPTERS = ['mock', 'petpooja', 'square']
const ADAPTER_LABELS = { mock: 'Mock', petpooja: 'Petpooja', square: 'Square' }
const ADAPTER_COLORS = { mock: '#9B8EC4', petpooja: '#FF8F00', square: '#3B82F6' }

// ── Dietary badges ────────────────────────────────────────────────────────────
// Colors + labels for each canonical dietary flag produced by _extract_dietary_flags()
const DIETARY_META = {
  jain:            { label: 'Jain',          bg: 'rgba(6,214,160,.15)',   border: 'rgba(6,214,160,.5)',   color: '#06D6A0' },
  no_onion_no_garlic: { label: 'No O/G',      bg: 'rgba(6,214,160,.10)',   border: 'rgba(6,214,160,.35)',  color: '#06D6A0' },
  vegan:           { label: 'Vegan',          bg: 'rgba(107,194,52,.15)',  border: 'rgba(107,194,52,.5)',  color: '#6BC234' },
  vegetarian:      { label: 'Veg',            bg: 'rgba(102,187,106,.15)', border: 'rgba(102,187,106,.5)', color: '#66BB6A' },
  gluten_free:     { label: 'GF',             bg: 'rgba(255,209,102,.15)', border: 'rgba(255,209,102,.5)', color: '#FFD166' },
  halal:           { label: 'Halal',          bg: 'rgba(96,165,250,.15)',  border: 'rgba(96,165,250,.5)',  color: '#60A5FA' },
  low_spice:       { label: 'Low Spice',      bg: 'rgba(251,146,60,.15)',  border: 'rgba(251,146,60,.5)',  color: '#FB923C' },
  dairy_free:      { label: 'Dairy-Free',     bg: 'rgba(167,139,250,.15)', border: 'rgba(167,139,250,.5)', color: '#A78BFA' },
  nut_free:        { label: 'Nut-Free',       bg: 'rgba(248,113,113,.15)', border: 'rgba(248,113,113,.5)', color: '#F87171' },
}

function DietaryBadges({ flags, specialInstructions }) {
  if ((!flags || flags.length === 0) && !specialInstructions) return null
  return (
    <div style={{ padding: '6px 12px 2px', borderBottom: '1px solid var(--border)' }}>
      {flags && flags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: specialInstructions ? 4 : 0 }}>
          {flags.map(flag => {
            const m = DIETARY_META[flag]
            if (!m) return (
              <span key={flag} style={{
                fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 10,
                background: 'rgba(90,122,153,.15)', border: '1px solid rgba(90,122,153,.4)', color: '#9B8EC4',
              }}>{flag.replace(/_/g,' ')}</span>
            )
            return (
              <span key={flag} style={{
                fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 10,
                background: m.bg, border: `1px solid ${m.border}`, color: m.color,
                letterSpacing: '.2px',
              }}>{m.label}</span>
            )
          })}
        </div>
      )}
      {specialInstructions && (
        <div style={{ fontSize: 10, color: '#9B8EC4', fontStyle: 'italic', paddingBottom: 4 }}>
          "{specialInstructions}"
        </div>
      )}
    </div>
  )
}

// ── KOT Card ─────────────────────────────────────────────────────────────────
function KOTCard({ order, adapter, onBumpOrder, onBumpItem, onMarkOOS, onInspect }) {
  const [checkedItems, setCheckedItems] = useState({})
  const [oosMenu, setOosMenu]           = useState(false)
  const slaColor = getSLAColor(order.created_at)
  const elapsed  = useElapsed(order.created_at)

  const allDone  = (order.items || []).every((_, i) => checkedItems[i] || order.items[i]?.prepared)
  const items    = order.items || []

  const toggleItem = (idx) => {
    const next = { ...checkedItems, [idx]: !checkedItems[idx] }
    setCheckedItems(next)
    if (order.items[idx]) {
      onBumpItem(order.id, order.items[idx].item_id || order.items[idx].sku || String(idx))
    }
  }

  return (
    <div style={styles.kotCard}>
      {/* SLA stripe */}
      <div style={{ ...styles.slaStripe, background: slaColor }} />

      {/* Header */}
      <div style={styles.kotHeader}>
        <div>
          <div style={styles.kotOrderNum}>
            #{(order.id || '').slice(-6).toUpperCase()}
          </div>
          <div style={styles.kotRoom}>Room {order.room_number || order.room_id || '—'}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ ...styles.kotTimer, color: slaColor }}>{elapsed}</div>
          <div style={styles.statusBadge}>
            {order.status === 'preparing' ? 'Preparing' : 'Received'}
          </div>
        </div>
      </div>

      {/* Adapter tag */}
      <div style={{ ...styles.adapterTag, background: ADAPTER_COLORS[adapter]+'22', color: ADAPTER_COLORS[adapter] }}>
        {ADAPTER_LABELS[adapter] || adapter}
      </div>

      {/* Dietary / allergen badges — parsed server-side from special_instructions */}
      <DietaryBadges
        flags={order.dietary_flags}
        specialInstructions={order.special_instructions}
      />

      {/* Items */}
      <div style={styles.itemList}>
        {items.map((item, idx) => {
          const done = checkedItems[idx] || item.prepared
          return (
            <div key={idx} style={{ ...styles.itemRow, opacity: done ? .45 : 1 }}>
              <label style={styles.itemCheck}>
                <input
                  type="checkbox" checked={!!done}
                  onChange={() => toggleItem(idx)}
                  style={{ accentColor: 'var(--primary)', width: 16, height: 16 }}
                />
              </label>
              <div style={styles.itemName}>
                <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{item.name || 'Item'}</span>
                {item.quantity > 1 && <span style={styles.qty}> × {item.quantity}</span>}
                {/* Per-item modifiers e.g. "extra butter", "no onion" */}
                {item.modifiers && item.modifiers.length > 0 && (
                  <div style={{ fontSize: 10, color: '#9B8EC4', marginTop: 2 }}>
                    {item.modifiers.join(' · ')}
                  </div>
                )}
              </div>
              <button
                style={styles.oosBtn}
                title="Mark Out of Stock (86)"
                onClick={() => onMarkOOS(item.item_id || item.sku || item.name, item.name)}
              >86</button>
            </div>
          )
        })}
      </div>

      {/* Footer actions */}
      <div style={styles.kotFooter}>
        <button style={styles.inspectBtn} onClick={() => onInspect(order)}>
          Inspect Payload
        </button>
        <button
          style={{ ...styles.bumpBtn, background: allDone ? 'var(--primary)' : 'var(--bg3)', color: allDone ? '#FFFFFF' : 'var(--text)' }}
          onClick={() => onBumpOrder(order.id, 'ready')}
        >
          {allDone ? '✓ Mark Ready' : 'Mark Ready'}
        </button>
      </div>
    </div>
  )
}

// Hook: re-render every 15s to update elapsed timers
function useElapsed(createdAt) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick(t => t+1), 15000)
    return () => clearInterval(id)
  }, [])
  return getElapsed(createdAt)
}

// ── Payload Inspector Drawer ───────────────────────────────────────────────────
function PayloadInspector({ order, adapter, onClose }) {
  const [tab, setTab] = useState('petpooja')
  if (!order) return null

  const pp  = order.petpooja_payload || generateMockPetpooja(order)
  const sq  = order.square_payload   || generateMockSquare(order)
  const raw = tab === 'petpooja' ? pp : sq

  return (
    <div style={styles.drawerOverlay} onClick={onClose}>
      <div style={styles.drawer} onClick={e => e.stopPropagation()}>
        <div style={styles.drawerHeader}>
          <div style={styles.drawerTitle}>Raw Payload Inspector</div>
          <div style={styles.drawerSub}>
            Order #{(order.id||'').slice(-6).toUpperCase()} · Room {order.room_number || order.room_id}
          </div>
          <button style={styles.drawerClose} onClick={onClose}>✕</button>
        </div>

        {/* Tab switcher */}
        <div style={styles.tabRow}>
          {['petpooja','square'].map(t => (
            <button key={t}
              style={{ ...styles.tab, ...(tab===t ? styles.tabActive : {}) }}
              onClick={() => setTab(t)}>
              {t === 'petpooja' ? 'Petpooja /save_order' : 'Square /v2/orders'}
            </button>
          ))}
        </div>

        <div style={styles.jsonWrapper}>
          <pre style={styles.jsonPre}>{JSON.stringify(raw, null, 2)}</pre>
        </div>

        <div style={styles.drawerFooter}>
          <div style={styles.schemaNote}>
            {tab === 'petpooja'
              ? 'Petpooja schema: app_key + app_secret + orderinfo{orderID, orderType, tableID} + items[]'
              : 'Square schema: idempotency_key + order{location_id, metadata{room_id, hotel_id}, line_items[], fulfillments[]}'}
          </div>
        </div>
      </div>
    </div>
  )
}

function generateMockPetpooja(order) {
  return {
    app_key:      '{{PETPOOJA_APP_KEY}}',
    app_secret:   '{{PETPOOJA_APP_SECRET}}',
    access_token: '{{PETPOOJA_ACCESS_TOKEN}}',
    restID:       '{{PETPOOJA_REST_ID}}',
    orderinfo: {
      orderID:      order.id,
      orderType:    '1',
      tableID:      order.room_id || order.room_number || '101',
      tableName:    `Room ${order.room_number || order.room_id || '101'}`,
      customerName: `Room ${order.room_number || '101'} Guest`,
      paymentType:  '0',
      orderNote:    order.special_instructions || '',
    },
    items: (order.items || []).map(item => ({
      itemID:   item.item_id || item.sku || '',
      name:     item.name,
      quantity: item.quantity || 1,
      variants: [],
      addons:   [],
      note:     '',
    })),
  }
}

function generateMockSquare(order) {
  return {
    idempotency_key: `idem-${order.id}`,
    order: {
      location_id:  '{{SQUARE_LOCATION_ID}}',
      reference_id: order.id,
      metadata: {
        room_id:  order.room_id || order.room_number || '101',
        hotel_id: HOTEL_ID,
        source:   'aura_voice_ai',
      },
      line_items: (order.items || []).map(item => ({
        name:              item.name,
        quantity:          String(item.quantity || 1),
        catalog_object_id: item.item_id || item.sku || '',
        note:              '',
        item_type:         'ITEM',
      })),
      fulfillments: [{
        type:  'DELIVERY',
        state: 'PROPOSED',
        delivery_details: {
          recipient: { display_name: `Room ${order.room_number || '101'}` },
          note: `Room service — Room ${order.room_number || '101'}`,
        },
      }],
    },
  }
}

// ── Gemini Live audio player ──────────────────────────────────────────────────
// Receives raw PCM audio chunks (base64) and plays them in sequence
class AudioPlayer {
  constructor() {
    this.ctx    = null
    this.queue  = []
    this.playing = false
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      this.ctx = new AudioContext({ sampleRate: 24000 })
    }
  }

  async play(b64) {
    this._ensureCtx()
    const bytes  = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const int16  = new Int16Array(bytes.buffer)
    const float32 = new Float32Array(int16.length)
    int16.forEach((v, i) => { float32[i] = v / 32768 })
    const buf = this.ctx.createBuffer(1, float32.length, 24000)
    buf.copyToChannel(float32, 0)
    this.queue.push(buf)
    if (!this.playing) this._drain()
  }

  _drain() {
    if (!this.queue.length) { this.playing = false; return }
    this.playing = true
    const buf    = this.queue.shift()
    const source = this.ctx.createBufferSource()
    source.buffer = buf
    source.connect(this.ctx.destination)
    source.onended = () => this._drain()
    source.start()
  }

  stop() {
    this.queue = []
    this.playing = false
  }
}

// ── Voice AI Panel — Gemini Live ──────────────────────────────────────────────
function VoiceAI({ orders, onBumpOrder, onMarkOOS }) {
  const [status, setStatus]         = useState('idle')   // idle | connecting | active | error
  const [transcript, setTranscript] = useState([])
  const [isSpeaking, setIsSpeaking] = useState(false)
  const wsRef       = useRef(null)
  const mediaRef    = useRef(null)
  const audioCtxRef = useRef(null)
  const processorRef = useRef(null)
  const playerRef   = useRef(new AudioPlayer())

  const addLine = (role, text) =>
    setTranscript(t => [...t.slice(-30), { role, text, ts: Date.now() }])

  // ── Connect to Gemini Live backend ────────────────────────────────────────
  const connect = async () => {
    setStatus('connecting')
    try {
      // Mic — optimised for noisy kitchen environment
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation:  true,
          noiseSuppression:  true,
          autoGainControl:   true,
          sampleRate:        16000,
          channelCount:      1,
        }
      })
      mediaRef.current = stream

      const wsUrl = `${BACKEND}/ws/kds-voice?hotel_id=${HOTEL_ID}`
      const ws    = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        setStatus('active')
        addLine('system', 'Chef AI online -- Gemini Live connected')
        _startMicStream(stream, ws)
      }

      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data)

        if (msg.type === 'audio_chunk') {
          setIsSpeaking(true)
          playerRef.current.play(msg.audio_b64)
        }
        if (msg.type === 'audio_done') {
          setIsSpeaking(false)
        }
        if (msg.type === 'transcript') {
          addLine(msg.role, msg.text)
          // If Gemini confirmed a bump or OOS, reflect it in UI immediately
          if (msg.role === 'assistant') _parseActionFromTranscript(msg.text)
        }
        if (msg.type === 'error')  addLine('error', msg.message)
        if (msg.type === 'pong')   {}  // keepalive ack
      }

      ws.onclose = () => {
        setStatus('idle')
        setIsSpeaking(false)
        playerRef.current.stop()
      }

      ws.onerror = () => {
        setStatus('error')
        addLine('error', 'WebSocket error — check backend connection')
      }

    } catch (err) {
      setStatus('error')
      addLine('error', `Mic error: ${err.message}`)
    }
  }

  // ── Mic → PCM → WebSocket ─────────────────────────────────────────────────
  const _startMicStream = (stream, ws) => {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    const ctx       = new AudioContext({ sampleRate: 16000 })
    const source    = ctx.createMediaStreamSource(stream)
    const processor = ctx.createScriptProcessor(4096, 1, 1)

    processor.onaudioprocess = (e) => {
      if (ws.readyState !== WebSocket.OPEN) return
      const pcm   = e.inputBuffer.getChannelData(0)
      const i16   = new Int16Array(pcm.length)
      pcm.forEach((v, i) => { i16[i] = Math.max(-32768, Math.min(32767, v * 32768)) })
      const b64   = btoa(String.fromCharCode(...new Uint8Array(i16.buffer)))
      ws.send(JSON.stringify({ type: 'audio_chunk', audio_b64: b64 }))
    }

    source.connect(processor)
    processor.connect(ctx.destination)
    audioCtxRef.current  = ctx
    processorRef.current = processor
  }

  // Parse Gemini's spoken text to reflect UI changes (belt-and-suspenders)
  const _parseActionFromTranscript = (text) => {
    const lower = text.toLowerCase()
    if (lower.includes("marked ready") || lower.includes("runner dispatched")) {
      // Firestore listener will update cards, but we could also trigger locally
    }
    if (lower.includes("86") || lower.includes("out of stock") || lower.includes("can no longer order")) {
      const nameMatch = text.match(/(.+?)\s+(?:is 86|86'd|is out of stock)/i)
      if (nameMatch) onMarkOOS(null, nameMatch[1].trim())
    }
  }

  const disconnect = () => {
    wsRef.current?.close()
    mediaRef.current?.getTracks().forEach(t => t.stop())
    processorRef.current?.disconnect()
    audioCtxRef.current?.close()
    playerRef.current.stop()
    setStatus('idle')
    setIsSpeaking(false)
  }

  // Send a typed text message (useful for demo without mic)
  const [demoText, setDemoText] = useState('')
  const sendDemoText = () => {
    if (!demoText.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    addLine('user', demoText)
    wsRef.current.send(JSON.stringify({ type: 'text_message', text: demoText }))
    setDemoText('')
  }

  const statusColors = { idle: 'var(--dim)', connecting: 'var(--gold)', active: 'var(--primary)', error: 'var(--red)' }
  const statusDots   = { idle: '○', connecting: '◌', active: '●', error: '✕' }
  const statusLabel  = { idle: 'Chef AI — Offline', connecting: 'Connecting to Gemini…', active: 'Chef AI — Live', error: 'Connection Error' }

  return (
    <div style={styles.voicePanel}>
      <div style={styles.voiceHeader}>
        <AuraLogo />
        <div style={{ marginLeft: 10 }}>
          <div style={styles.voicePanelTitle}>Kitchen Voice AI — Chef</div>
          <div style={{ ...styles.voiceStatus, color: statusColors[status] }}>
            {statusDots[status]} {statusLabel[status]}
            {isSpeaking && <span style={{ color: 'var(--primary)', marginLeft: 8 }}>speaking</span>}
          </div>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          {/* Demo text input — judges can type if no mic */}
          {status === 'active' && (
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                style={styles.demoInput}
                value={demoText}
                onChange={e => setDemoText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendDemoText()}
                placeholder='Type a command…'
              />
              <button style={styles.sendBtn} onClick={sendDemoText}>Send</button>
            </div>
          )}
          {status === 'idle' && (
            <button style={styles.voiceBtn} onClick={connect}>
              Connect Chef AI
            </button>
          )}
          {status === 'connecting' && (
            <button style={{ ...styles.voiceBtn, opacity: .6 }} disabled>Connecting…</button>
          )}
          {(status === 'active' || status === 'error') && (
            <button style={{ ...styles.voiceBtn, background: 'rgba(255,83,112,.1)', color: 'var(--red)', borderColor: 'rgba(255,83,112,.4)' }} onClick={disconnect}>
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Mic wave animation when active */}
      {status === 'active' && (
        <div style={styles.micWave}>
          {[...Array(5)].map((_, i) => (
            <div key={i} style={{ ...styles.waveBar, animationDelay: `${i * 0.1}s` }} />
          ))}
          <span style={{ marginLeft: 10, fontSize: 11, color: 'var(--dim)' }}>
            Listening — speak naturally in English or Hindi
          </span>
        </div>
      )}

      {/* Transcript */}
      <div style={styles.transcriptBox}>
        {transcript.length === 0 ? (
          <div style={styles.transcriptPlaceholder}>
            Say: "bump order 2A4B" · "86 dal makhani" · "how many orders pending?" · "fire order 3C1D"
          </div>
        ) : (
          transcript.map((t, i) => (
            <div key={i} style={{
              ...styles.transcriptLine,
              color: t.role === 'user'      ? 'var(--text)'  :
                     t.role === 'assistant' ? 'var(--primary)'  :
                     t.role === 'error'     ? 'var(--red)'   :
                     t.role === 'system'    ? 'var(--gold)'  : 'var(--dim)',
            }}>
              <span style={{ opacity: .5, marginRight: 6, fontSize: 10 }}>
                {t.role === 'user' ? '>' : t.role === 'assistant' ? '<' : t.role === 'system' ? 'i' : '!'}
              </span>
              {t.text}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// ── OOS Toast ─────────────────────────────────────────────────────────────────
function OOSToast({ toast, onDone }) {
  useEffect(() => {
    const id = setTimeout(onDone, 4000)
    return () => clearTimeout(id)
  }, [toast])

  if (!toast) return null
  return (
    <div style={styles.oosToast}>
      <span style={{ color: 'var(--red)', fontWeight: 700 }}>86'd:</span> {toast}
      <span style={{ color: 'var(--dim)', fontSize: 11, marginLeft: 8 }}>AI menu updated — guests can't order this item</span>
    </div>
  )
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [orders, setOrders]           = useState([])
  const [adapter, setAdapter]         = useState('mock')
  const [inspecting, setInspecting]   = useState(null)
  const [oosToast, setOosToast]       = useState(null)
  const [securityLog, setSecurityLog] = useState([])
  const [authReady, setAuthReady]     = useState(false)
  const [darkMode, setDarkMode]       = useState(() => localStorage.getItem('aura-theme') === 'dark')

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    localStorage.setItem('aura-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  // Authenticate KDS with kitchen service account so Firestore rules allow order reads/writes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setAuthReady(true)
      } else {
        try {
          await signInWithEmailAndPassword(auth, 'kitchen@demo-hotel.com', 'aura@2024')
        } catch (err) {
          console.warn('KDS auto-auth failed:', err.message)
          setAuthReady(true)
        }
      }
    })
    return unsub
  }, [])

  // Real-time orders from Firestore
  useEffect(() => {
    if (!authReady) return
    const q = query(
      collection(db, 'hotels', HOTEL_ID, 'orders'),
      where('status', 'in', ['received', 'preparing'])
    )
    return onSnapshot(q, snap => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const ta = a.created_at?.toDate?.()?.getTime() || 0
          const tb = b.created_at?.toDate?.()?.getTime() || 0
          return ta - tb
        })
      setOrders(docs)
    }, (err) => console.warn('KDS orders listener:', err.message))
  }, [authReady])

  // Real-time security log (last 5 events)
  useEffect(() => {
    if (!authReady) return
    const q = query(collection(db, 'hotels', HOTEL_ID, 'security_log'))
    return onSnapshot(q, snap => {
      const events = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.ts?.toDate?.()?.getTime()||0) - (a.ts?.toDate?.()?.getTime()||0))
        .slice(0, 5)
      setSecurityLog(events)
    }, (err) => console.warn('KDS security_log listener:', err.message))
  }, [authReady])

  const bumpOrder = useCallback(async (orderId, status) => {
    // Optimistic update
    setOrders(prev => prev.filter(o => o.id !== orderId))
    // Firestore
    try {
      await updateDoc(doc(db, 'hotels', HOTEL_ID, 'orders', orderId), { status, updated_at: serverTimestamp() })
    } catch (e) { console.warn('bump order:', e) }
    // Backend webhook (non-blocking)
    fetch(`${BACKEND_HTTP}/api/kds/order/${orderId}/status?hotel_id=${HOTEL_ID}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }).catch(() => {})
  }, [])

  const bumpItem = useCallback(async (orderId, itemSku) => {
    try {
      const ref = doc(db, 'hotels', HOTEL_ID, 'orders', orderId)
      const snap = await getDoc(ref)
      if (!snap.exists()) return
      const items = (snap.data().items || []).map(it =>
        (it.item_id === itemSku || it.sku === itemSku || it.name === itemSku)
          ? { ...it, prepared: true }
          : it
      )
      await updateDoc(ref, { items, updated_at: serverTimestamp() })
    } catch (e) { console.warn('bump item:', e) }
  }, [])

  const markOOS = useCallback(async (itemSku, itemName) => {
    const displayName = itemName || itemSku || 'Item'
    setOosToast(displayName)
    // Backend webhook: item-oos → Firestore menu update → AI context update
    fetch(`${BACKEND_HTTP}/api/kds/webhook/item-oos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hotel_id:  HOTEL_ID,
        item_sku:  itemSku || itemName,
        item_name: itemName,
        available: false,
        adapter,
      }),
    }).catch(err => console.warn('OOS webhook:', err))
  }, [adapter])

  // Stat counters
  const statReceived  = orders.filter(o => o.status === 'received').length
  const statPreparing = orders.filter(o => o.status === 'preparing').length
  const statOverSLA   = orders.filter(o => {
    if (!o.created_at) return false
    const ms = Date.now() - new Date(o.created_at?.toDate?.() || o.created_at).getTime()
    return ms / 60000 > SLA_YELLOW
  }).length

  return (
    <div style={styles.root}>
      {/* ── Top bar ── */}
      <header style={styles.topBar}>
        <div style={styles.topBarLeft}>
          <AuraLogo />
          <div style={{ marginLeft: 10 }}>
            <div style={{ ...styles.topBarTitle, color: darkMode ? '#F8FAFC' : '#000000' }}>AURA Kitchen</div>
            <div style={styles.topBarSub}>Kitchen Display System</div>
          </div>
        </div>

        {/* Stats strip */}
        <div style={styles.statsStrip}>
          <StatChip label="Received"  value={statReceived}  color="var(--dim)" />
          <StatChip label="Preparing" value={statPreparing} color="var(--gold)" />
          <StatChip label="Over SLA"  value={statOverSLA}   color="var(--red)" />
          <StatChip label="Total"     value={orders.length} color="var(--primary)" />
        </div>

        <button
          onClick={() => setDarkMode(d => !d)}
          title="Toggle theme"
          style={{
            background: 'var(--bg3)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '6px 8px', color: 'var(--dim)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          }}
        >
          {darkMode ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
          )}
        </button>

        <div style={styles.clock}>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
      </header>

      {/* ── KOT grid ── */}
      <main style={styles.kotGrid}>
        {orders.length === 0 ? (
          <div style={styles.emptyState}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>✓</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary)' }}>All caught up!</div>
            <div style={{ color: 'var(--dim)', marginTop: 6 }}>No active orders in the queue</div>
          </div>
        ) : (
          orders.map(order => (
            <KOTCard
              key={order.id}
              order={order}
              adapter={adapter}
              onBumpOrder={bumpOrder}
              onBumpItem={bumpItem}
              onMarkOOS={markOOS}
              onInspect={setInspecting}
            />
          ))
        )}
      </main>

      {/* ── Security log strip ── */}
      {securityLog.length > 0 && (
        <div style={styles.secLog}>
          <span style={{ color: 'var(--gold)', fontWeight: 700, marginRight: 8 }}>Security</span>
          {securityLog.slice(0,3).map((e, i) => (
            <span key={i} style={{ marginRight: 16, color: e.event_type.includes('INJECTION') ? 'var(--red)' : 'var(--dim)', fontSize: 11 }}>
              {e.event_type}{e.details?.room_id ? ` (Room ${e.details.room_id})` : ''}
            </span>
          ))}
        </div>
      )}

      {/* ── Payload Inspector drawer ── */}
      {inspecting && (
        <PayloadInspector order={inspecting} adapter={adapter} onClose={() => setInspecting(null)} />
      )}

      {/* ── OOS Toast ── */}
      <OOSToast toast={oosToast} onDone={() => setOosToast(null)} />
    </div>
  )
}

function StatChip({ label, value, color }) {
  return (
    <div style={styles.statChip}>
      <div style={{ ...styles.statValue, color }}>{value}</div>
      <div style={styles.statLabel}>{label}</div>
    </div>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = {
  root: {
    display: 'flex', flexDirection: 'column',
    height: '100vh', overflow: 'hidden',
    background: 'var(--bg)',
  },

  // Top bar
  topBar: {
    display: 'flex', alignItems: 'center', gap: 16,
    padding: '10px 20px',
    background: 'var(--bg2)',
    borderBottom: '1px solid var(--border)',
    flexShrink: 0,
  },
  topBarLeft: { display: 'flex', alignItems: 'center' },
  topBarTitle: { fontSize: 16, fontWeight: 800, letterSpacing: '.5px', color: 'var(--primary)' },
  topBarSub:   { fontSize: 10, color: 'var(--dim)', letterSpacing: '.5px' },

  statsStrip: { display: 'flex', gap: 4, marginLeft: 'auto' },
  statChip:   { padding: '5px 12px', background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 8, textAlign: 'center', minWidth: 64 },
  statValue:  { fontSize: 20, fontWeight: 800, lineHeight: 1 },
  statLabel:  { fontSize: 9, color: 'var(--dim)', letterSpacing: '.6px', textTransform: 'uppercase', marginTop: 2 },

  adapterSwitcher: { display: 'flex', alignItems: 'center', gap: 6, marginLeft: 16 },
  adapterLabel: { fontSize: 10, color: 'var(--dim)', fontWeight: 700, letterSpacing: '.5px' },
  adapterChip:  { padding: '5px 11px', border: '1px solid', borderRadius: 20, fontSize: 11, fontWeight: 700, cursor: 'pointer', transition: 'all .2s' },

  clock: { fontSize: 14, fontWeight: 700, color: 'var(--dim)', marginLeft: 8, minWidth: 50 },

  // Voice AI
  voicePanel: {
    background: 'var(--bg2)',
    borderBottom: '1px solid var(--border)',
    padding: '10px 20px',
    flexShrink: 0,
  },
  voiceHeader: { display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 },
  voicePanelTitle: { fontSize: 12, fontWeight: 700, color: 'var(--text)' },
  voiceStatus:     { fontSize: 10 },
  voiceBtn: {
    padding: '6px 14px', background: 'var(--bg3)',
    border: '1px solid var(--border)', borderRadius: 20,
    color: 'var(--primary)', fontSize: 11, fontWeight: 700,
    cursor: 'pointer', transition: 'all .2s',
  },
  transcriptBox: {
    minHeight: 28, maxHeight: 60, overflowY: 'auto',
    display: 'flex', flexWrap: 'wrap', gap: '2px 20px', alignItems: 'flex-start',
  },
  transcriptPlaceholder: { fontSize: 11, color: 'var(--dim)', fontStyle: 'italic', padding: '4px 0' },
  transcriptLine: { fontSize: 11, padding: '1px 0', maxWidth: '100%' },

  micWave: {
    display: 'flex', alignItems: 'center', gap: 3,
    padding: '4px 0 6px',
  },
  waveBar: {
    width: 3, height: 14, background: 'var(--primary)', borderRadius: 2,
    animation: 'waveAnim 0.8s ease-in-out infinite alternate',
  },
  demoInput: {
    padding: '6px 10px', fontSize: 11, background: 'var(--bg3)',
    border: '1px solid var(--border)', borderRadius: 8,
    color: 'var(--text)', outline: 'none', width: 220,
  },
  sendBtn: {
    padding: '6px 12px', fontSize: 11, fontWeight: 700,
    background: 'rgba(167,139,250,.15)', border: '1px solid var(--primary)',
    borderRadius: 8, color: 'var(--primary)', cursor: 'pointer',
  },

  // KOT grid
  kotGrid: {
    flex: 1, overflowY: 'auto',
    padding: '16px 20px',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: 14,
    alignContent: 'start',
  },
  emptyState: {
    gridColumn: '1 / -1',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    padding: '80px 20px', textAlign: 'center',
  },

  // KOT card
  kotCard: {
    position: 'relative',
    background: 'var(--card)',
    border: '1px solid var(--border)',
    borderRadius: 14,
    overflow: 'hidden',
    display: 'flex', flexDirection: 'column',
    animation: 'fadeSlideIn .3s ease',
  },
  slaStripe: { height: 4, flexShrink: 0, transition: 'background .5s' },
  kotHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    padding: '12px 14px 8px',
  },
  kotOrderNum: { fontSize: 20, fontWeight: 800, letterSpacing: 1, color: 'var(--text)' },
  kotRoom:     { fontSize: 11, color: 'var(--dim)', marginTop: 2 },
  kotTimer:    { fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums', textAlign: 'right' },
  statusBadge: { fontSize: 10, color: 'var(--dim)', textAlign: 'right', marginTop: 2 },

  adapterTag: {
    alignSelf: 'flex-start', margin: '0 14px 8px',
    padding: '2px 8px', borderRadius: 20, fontSize: 9, fontWeight: 800, letterSpacing: .5,
  },

  itemList: { padding: '0 14px', flex: 1 },
  itemRow: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '8px 0',
    borderBottom: '1px solid var(--border)',
    transition: 'opacity .3s',
  },
  itemCheck: { flexShrink: 0, cursor: 'pointer', display: 'flex', alignItems: 'center' },
  itemName:  { flex: 1, fontSize: 13, color: 'var(--text)' },
  qty:       { color: 'var(--gold)', fontWeight: 700 },
  oosBtn: {
    padding: '2px 7px', fontSize: 9, fontWeight: 800,
    background: 'rgba(255,83,112,.1)', color: 'var(--red)',
    border: '1px solid rgba(255,83,112,.3)', borderRadius: 6,
    cursor: 'pointer', letterSpacing: .5, transition: 'all .2s',
    flexShrink: 0,
  },

  kotFooter: {
    display: 'flex', gap: 8, padding: '10px 14px',
    borderTop: '1px solid var(--border)',
  },
  inspectBtn: {
    flex: 1, padding: '8px', fontSize: 11, fontWeight: 600,
    background: 'transparent', border: '1px solid var(--border)',
    borderRadius: 9, color: 'var(--dim)', cursor: 'pointer', transition: 'all .2s',
  },
  bumpBtn: {
    flex: 1, padding: '8px', fontSize: 12, fontWeight: 700,
    border: '1px solid var(--border)', borderRadius: 9, cursor: 'pointer', transition: 'all .3s',
  },

  // Payload Inspector drawer
  drawerOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(13,10,26,.7)', backdropFilter: 'blur(4px)',
    zIndex: 100, display: 'flex', justifyContent: 'flex-end',
  },
  drawer: {
    width: 540, maxWidth: '100vw',
    background: 'var(--bg2)', borderLeft: '1px solid var(--border)',
    display: 'flex', flexDirection: 'column', height: '100%',
  },
  drawerHeader: {
    padding: '18px 20px 14px',
    borderBottom: '1px solid var(--border)',
    position: 'relative',
  },
  drawerTitle: { fontSize: 16, fontWeight: 800, color: 'var(--primary)' },
  drawerSub:   { fontSize: 11, color: 'var(--dim)', marginTop: 3 },
  drawerClose: {
    position: 'absolute', top: 14, right: 14,
    background: 'transparent', border: 'none', color: 'var(--dim)',
    fontSize: 18, cursor: 'pointer',
  },
  tabRow: { display: 'flex', borderBottom: '1px solid var(--border)' },
  tab: {
    flex: 1, padding: '10px', fontSize: 12, fontWeight: 600,
    background: 'transparent', border: 'none', borderBottom: '2px solid transparent',
    color: 'var(--dim)', cursor: 'pointer', transition: 'all .2s',
  },
  tabActive: { color: 'var(--primary)', borderBottomColor: 'var(--primary)' },
  jsonWrapper: { flex: 1, overflow: 'auto', padding: '12px 16px' },
  jsonPre: {
    fontSize: 11, lineHeight: 1.6, color: '#8BC8F0',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Courier New', monospace",
    whiteSpace: 'pre-wrap', wordBreak: 'break-all',
  },
  drawerFooter: { padding: '12px 16px', borderTop: '1px solid var(--border)' },
  schemaNote: { fontSize: 10, color: 'var(--dim)', lineHeight: 1.5 },

  // Security log
  secLog: {
    padding: '6px 20px',
    background: 'rgba(201,149,108,.05)',
    borderTop: '1px solid rgba(201,149,108,.15)',
    display: 'flex', alignItems: 'center', flexShrink: 0,
    overflow: 'hidden',
  },

  // OOS Toast
  oosToast: {
    position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
    background: 'var(--bg2)', border: '1px solid var(--red)',
    borderRadius: 12, padding: '12px 20px',
    fontSize: 13, zIndex: 200, boxShadow: '0 8px 32px rgba(0,0,0,.5)',
    animation: 'fadeSlideIn .3s ease',
    maxWidth: 500, textAlign: 'center',
  },
}

// Inject keyframe animations
const styleEl = document.createElement('style')
styleEl.textContent = `
  @keyframes fadeSlideIn { from { opacity:0; transform: translateY(8px); } to { opacity:1; transform: none; } }
  @keyframes waveAnim    { from { transform: scaleY(0.4); } to { transform: scaleY(1.6); } }
`
document.head.appendChild(styleEl)
