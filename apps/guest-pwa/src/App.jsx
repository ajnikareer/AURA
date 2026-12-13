import React, {
  useState, useEffect, useCallback,
  useLayoutEffect, useRef
} from 'react'
import WaveVisualizer     from './components/WaveVisualizer'
import ServicesScreen     from './components/ServicesScreen'
import RequestsScreen     from './components/RequestsScreen'
import ExploreScreen      from './components/ExploreScreen'
import ChatWidget         from './components/ChatWidget'
import { useGeminiLive }   from './hooks/useGeminiLive'
import { useHotelConfig }  from './hooks/useHotelConfig'
import { useOrderTracking } from './hooks/useOrderTracking'
import styles from './App.module.css'

/* ── URL params + localStorage persistence (zero QR rescan) ─ */
const AUTH_STORAGE_KEY = 'aura-room-auth'

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(base64))
  } catch { return null }
}

const urlParams = new URLSearchParams(window.location.search)
const IS_DEMO   = urlParams.get('demo') === '1'

function resolveRoomContext() {
  const urlToken  = urlParams.get('token') || null

  if (urlToken) {
    const claims = decodeJwtPayload(urlToken)
    if (claims?.room_id) {
      const ctx = {
        token:      urlToken,
        hotelId:    claims.hotel_id || 'demo-hotel',
        roomNumber: claims.room_id,
        exp:        claims.exp || null,
      }
      if (!IS_DEMO) {
        try { localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(ctx)) } catch {}
      }
      return ctx
    }
  }

  // Launched from Home Screen (/) — restore ONLY if a valid signed Room JWT was previously saved
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (saved?.token && (!saved.exp || saved.exp * 1000 > Date.now())) {
        return {
          token:      saved.token,
          hotelId:    saved.hotelId || 'demo-hotel',
          roomNumber: saved.roomNumber || '101',
        }
      }
      localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  } catch {}

  return null
}

const roomCtx     = resolveRoomContext()
const ROOM_TOKEN  = roomCtx?.token || null
const HOTEL_ID    = roomCtx?.hotelId || 'demo-hotel'
const ROOM_NUMBER = roomCtx?.roomNumber || null
const SESSION_KEY = ROOM_NUMBER ? `aura-session-${HOTEL_ID}-${ROOM_NUMBER}` : null

function loadSession() {
  if (IS_DEMO || !SESSION_KEY) return null
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const s = JSON.parse(raw)
    if (s.checkOut && new Date(s.checkOut) < new Date()) return null
    return s
  } catch { return null }
}

function autoSession() {
  // Create a minimal session automatically — no form needed.
  // AI will ask for name conversationally on first connect.
  const s = {
    sessionId:   `${HOTEL_ID}-${ROOM_NUMBER}-${Date.now()}`,
    guestName:   null,
    roomNumber:  ROOM_NUMBER,
    hotelId:     HOTEL_ID,
    createdAt:   new Date().toISOString(),
  }
  if (!IS_DEMO && SESSION_KEY) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)) } catch {}
  }
  return s
}

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good Morning'
  if (h < 17) return 'Good Afternoon'
  return 'Good Evening'
}

/* ── SVG icons ───────────────────────────────────────── */
const Ic = ({ c, s = 20 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round">{c}</svg>
)

const ICONS = {
  mic:      <><rect x="9" y="1" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0014 0"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></>,
  grid:     <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  clip:     <><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/></>,
  sun:      <><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></>,
  moon:     <><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></>,
  food:     <><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></>,
  spa:      <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
  towel:    <><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></>,
  checkout: <><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></>,
  search:   <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
  taxi:     <><rect x="1" y="8" width="22" height="12" rx="2"/><path d="M5 8V6a2 2 0 012-2h10a2 2 0 012 2v2"/><circle cx="8.5" cy="14.5" r="1.5"/><circle cx="15.5" cy="14.5" r="1.5"/></>,
}

/* ── Suggestion chips config (top 3 compact) ──────────── */
const SUGGESTIONS = [
  { icon: 'food',  label: 'Order food',   text: 'I would like to order food to my room' },
  { icon: 'spa',   label: 'Book spa',     text: 'I want to book a spa appointment' },
  { icon: 'towel', label: 'Extra towels', text: 'Can I get extra towels please?' },
]

/* ════════════════════════════════════════════════════════
   APP
   ════════════════════════════════════════════════════════ */
const CHAT_STORAGE_KEY = `aura-chat-${HOTEL_ID}-${ROOM_NUMBER}`

function loadSavedMessages() {
  if (IS_DEMO) return []
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (parsed?.ts && (Date.now() - parsed.ts) > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(CHAT_STORAGE_KEY)
      return []
    }
    return Array.isArray(parsed?.messages) ? parsed.messages : []
  } catch { return [] }
}

/* ── QR-Only Landing Gate (shown when opened directly without a Room QR) ── */
const API_BASE = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8000'
const QR_DEMO_SECRET = import.meta.env.VITE_QR_SECRET || 'aura-demo-qr-secret'

function QrRequiredScreen() {
  const [launching, setLaunching] = useState(false)

  const launchDemoRoom = async () => {
    setLaunching(true)
    try {
      const res = await fetch(`${API_BASE}/api/auth/room-token`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ hotel_id: 'demo-hotel', room_id: '304', qr_secret: QR_DEMO_SECRET }),
      })
      const data = await res.json()
      if (data?.token) {
        window.location.search = `?token=${encodeURIComponent(data.token)}&demo=1`
        return
      }
    } catch {}
    setLaunching(false)
  }

  return (
    <div className={styles.qrGate}>
      <div className={styles.qrGateCard}>
        <div className={styles.qrLogo}>A</div>
        <h1 className={styles.qrTitle}>AURA</h1>
        <p className={styles.qrSub}>
          Your AI-powered 24/7 hotel concierge for instant room dining, housekeeping, spa bookings, and concierge requests.
        </p>
        <div className={styles.qrFeatures}>
          <span>🍽️ Voice Room Dining</span>
          <span>🛏️ Instant Housekeeping</span>
          <span>🌐 English &amp; Indic Languages</span>
        </div>
        <div className={styles.qrNotice}>
          <strong>Scan Your Room QR Code</strong>
          <p>To protect your room privacy, please scan the QR code placed inside your hotel room to launch your personal AURA assistant.</p>
        </div>
        <button
          className={styles.qrDemoBtn}
          onClick={launchDemoRoom}
          disabled={launching}
        >
          {launching ? 'Launching Room 304…' : '🚀 Launch Judge Demo (Room 304)'}
        </button>
        <p className={styles.qrDemoNote}>
          Note: Demo Room 304 starts a fresh stateless session on every visit so anyone can test immediately. Real Room QR scans persist your stay &amp; chat history.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  if (!roomCtx) return <QrRequiredScreen />
  return <GuestApp />
}

function GuestApp() {
  const { config, loading } = useHotelConfig(HOTEL_ID)
  const [session, setSession]       = useState(() => loadSession() || autoSession())
  const [tab, setTab]               = useState('mira')       // 'requests' | 'mira' | 'services'
  const [darkMode, setDarkMode]     = useState(() => (IS_DEMO ? false : localStorage.getItem('aura-theme') === 'dark'))
  const [micEnabled, setMicEnabled] = useState(false)        // true after first mic grant
  const [messages, setMessages]     = useState(() => loadSavedMessages()) // persisted chat history [{role,text,id}]
  const [lastOrderId, setLastOrderId]   = useState(null)
  const [requestCount, setRequestCount] = useState(0)
  const chatBottomRef = useRef(null)

  /* Persist chat history (messages + inline widgets) across reloads / 30m+ reopens (disabled in ?demo=1) */
  useEffect(() => {
    if (IS_DEMO) return
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify({
        ts: Date.now(),
        messages: messages.slice(-50),
      }))
    } catch {}
  }, [messages])

  /* ── PWA Install ("Add to Home Screen") ──────────────── */
  const [isStandalone, setIsStandalone] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  )
  const [installPrompt, setInstallPrompt] = useState(null)
  const [installTip, setInstallTip]       = useState('')

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault()
      setInstallPrompt(e)
    }
    const onInstalled = () => {
      setIsStandalone(true)
      setInstallPrompt(null)
      setInstallTip('')
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const handleInstallClick = useCallback(async () => {
    if (installPrompt) {
      installPrompt.prompt()
      const { outcome } = await installPrompt.userChoice
      if (outcome === 'accepted') {
        setInstallPrompt(null)
        setInstallTip('')
      }
      return
    }
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream
    setInstallTip(prev => prev ? '' : (
      isIos
        ? 'Tap Share (□↑) below → "Add to Home Screen"'
        : 'Open browser menu (⋮) → "Add to Home screen"'
    ))
  }, [installPrompt])

  /* dark mode */
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    localStorage.setItem('aura-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  /* chat transcript handler */
  const lastRoleRef = useRef(null)
  const handleTranscript = useCallback((data) => {
    if (data.role === 'assistant' || data.role === 'model') {
      const chunk = data.text || ''
      if (!chunk) return
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (data.partial && last?.role === 'mira') {
          // Stream into last bubble
          const updated = [...prev]
          updated[updated.length - 1] = { ...last, text: last.text + chunk }
          return updated
        }
        return [...prev, { role: 'mira', text: chunk, id: `m-${Date.now()}-${Math.random()}` }]
      })
      lastRoleRef.current = 'mira'
    } else if (data.role === 'user' && data.text) {
      const chunk = data.text
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (data.partial && last?.role === 'user') {
          const updated = [...prev]
          updated[updated.length - 1] = { ...last, text: last.text + chunk }
          return updated
        }
        return [...prev, { role: 'user', text: chunk, id: `u-${Date.now()}-${Math.random()}` }]
      })
      lastRoleRef.current = 'user'
    }
  }, [])

  /* auto-scroll chat to bottom on new message */
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  /* dynamic content — inject rich widgets into chat stream */
  const WIDGET_TYPES = ['menu', 'spa_slots', 'spa_confirmed', 'order_confirmed',
                        'ticket_created', 'info_card', 'tracking', 'bill_preview']
  const handleDynamicContent = useCallback((content) => {
    // Track order / ticket / spa for status polling and Requests badge
    if (content.type === 'order_confirmed' && content.order?.id) {
      setLastOrderId(content.order.id)
      setRequestCount(c => c + 1)
    } else if (content.type === 'ticket_created' || content.type === 'spa_confirmed') {
      setRequestCount(c => c + 1)
    }
    // Update session when AI collects guest name
    if (content.type === 'guest_name_captured' && content.name) {
      const cleaned = content.name.trim()
      if (!cleaned || ['mira', 'aura', 'assistant'].includes(cleaned.toLowerCase())) return
      setSession(prev => {
        const updated = { ...prev, guestName: cleaned }
        if (!IS_DEMO && SESSION_KEY) {
          try { localStorage.setItem(SESSION_KEY, JSON.stringify(updated)) } catch {}
        }
        return updated
      })
      return
    }
    // Inject rich widget into chat
    if (WIDGET_TYPES.includes(content.type)) {
      setMessages(prev => [
        ...prev,
        { role: 'widget', data: content, id: `w-${content.type}-${Date.now()}` }
      ])
    }
  }, [])

  useOrderTracking({
    hotelId: lastOrderId ? HOTEL_ID : null,
    orderId: lastOrderId,
    onStatusChange: handleDynamicContent,
  })

  /* Gemini Live hook — WS auto-connects on mount */
  const {
    state: aiState,
    latency,
    authMode,
    isMuted,
    startListening,
    stopListening,
    toggleMute,
    sendText,
  } = useGeminiLive({
    hotelId:          HOTEL_ID,
    roomToken:        ROOM_TOKEN,
    roomNumber:       ROOM_NUMBER,
    sessionId:        session?.sessionId,
    guestName:        session?.guestName,
    initialMessages:  messages,
    onTranscript:     handleTranscript,
    onDynamicContent: handleDynamicContent,
    onStateChange:    () => {},
    onLatency:        () => {},
  })

  /* Clean up any accidentally saved AI persona name in localStorage */
  useEffect(() => {
    if (session?.guestName && ['mira', 'aura'].includes(session.guestName.trim().toLowerCase())) {
      setSession(prev => {
        const updated = { ...prev, guestName: null }
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(updated)) } catch {}
        return updated
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* Auto-start live mic if browser permission is already granted */
  useEffect(() => {
    if (micEnabled) return
    let active = true
    const tryAutoMic = async () => {
      if (!active || micEnabled) return
      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({ name: 'microphone' })
          if (perm.state === 'denied') return
        } else {
          return
        }
      } catch {
        return
      }
      const ok = await startListening()
      if (ok && active) setMicEnabled(true)
    }
    if (aiState === 'ready' || aiState === 'speaking') {
      tryAutoMic()
    }
    return () => { active = false }
  }, [aiState, micEnabled, startListening])

  /* Pause mic when switching away from Mira tab, resume when returning */
  useEffect(() => {
    if (!micEnabled) return
    if (tab !== 'mira' && !isMuted) {
      toggleMute()
    } else if (tab === 'mira' && isMuted) {
      toggleMute()
    }
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── First activation (mic permission) ──────────────── */
  const activate = useCallback(async () => {
    if (!micEnabled) {
      const ok = await startListening()
      if (ok) setMicEnabled(true)
      return
    }
    toggleMute()
  }, [micEnabled, startListening, toggleMute])

  /* ── Chip tap ──────────────────────────────────────── */
  const handleChip = useCallback(async (chipText) => {
    if (!micEnabled) {
      const ok = await startListening()
      if (ok) setMicEnabled(true)
      setTimeout(() => sendText(chipText), 200)
    } else {
      sendText(chipText)
    }
  }, [micEnabled, startListening, sendText])

  const miraName = config?.avatarName || 'Mira'

  /* ── Loading / Welcome ───────────────────────────────── */
  if (loading) return (
    <div className={styles.splash}>
      <div className={styles.splashLogo}>A</div>
      <div className={styles.splashName}>AURA</div>
    </div>
  )

  const guestFirst = session?.guestName?.split(' ')[0] || null

  return (
    <div className={styles.app}>

      {/* ── Top bar ── */}
      <div className={styles.topBar}>
        <div className={styles.greeting}>
          {guestFirst ? (
            <>
              <div className={styles.greetLine}>{getGreeting()},</div>
              <div className={styles.guestName}>{guestFirst}</div>
            </>
          ) : (
            <>
              <div className={styles.greetLine}>{config?.hotelName || 'Welcome'}</div>
              <div className={styles.guestName}>Room {ROOM_NUMBER}</div>
            </>
          )}
        </div>
        <div className={styles.topBadges}>
          <span
            className={`${styles.statusPill} ${authMode === 'jwt' ? styles.pillVerified : ''}`}
            title={authMode === 'jwt' ? 'Cryptographically verified Room JWT' : 'Demo Room Mode'}
          >
            {authMode === 'jwt' ? '🔒' : '🏨'} Room {ROOM_NUMBER}
          </span>
          {latency?.ttfb_ms != null && (
            <span
              className={`${styles.statusPill} ${latency.ttfb_ms < 500 ? styles.pillFast : styles.pillSlow}`}
              title={`End-to-end TTFB: ${latency.ttfb_ms}ms${latency.model_ms ? ` (Gemini: ${latency.model_ms}ms)` : ''}`}
            >
              ⚡ {latency.ttfb_ms}ms
            </span>
          )}
          <button
            className={styles.themeBtn}
            onClick={() => setTab(tab === 'requests' ? 'mira' : 'requests')}
            title="Live Requests"
            style={{ position: 'relative' }}
          >
            <Ic s={17} c={ICONS.clip} />
            {requestCount > 0 && (
              <span style={{
                position: 'absolute', top: -4, right: -4,
                minWidth: 16, height: 16, borderRadius: 999,
                background: '#EF4444', color: '#FFFFFF',
                fontSize: 10, fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '0 4px',
              }}>
                {requestCount}
              </span>
            )}
          </button>
          <button className={styles.themeBtn} onClick={() => setDarkMode(d => !d)}>
            <Ic s={17} c={darkMode ? ICONS.sun : ICONS.moon} />
          </button>
        </div>
      </div>

      {installTip && (
        <div className={styles.installTipBar} onClick={() => setInstallTip('')}>
          <span>📲 {installTip}</span>
          <span className={styles.installTipClose}>✕</span>
        </div>
      )}

      {/* ════════════════════════ TAB CONTENT ════════════════════════ */}

      {/* ── MIRA TAB ── */}
      {tab === 'mira' && (
        <div className={styles.miraTab}>

          {/* ── Chat area with wave background ── */}
          <div className={styles.chatArea} onClick={!micEnabled ? activate : undefined}>

            {/* Wave visualizer — full-size background */}
            <div className={styles.chatWaveBg}>
              <WaveVisualizer aiState={aiState} height={260} darkMode={darkMode} />
            </div>

            {/* Messages scroll */}
            <div className={styles.chatScroll}>
              {messages.length === 0 && (
                <div className={styles.chatEmpty}>
                  <div className={styles.chatEmptyTitle}>
                    How can I <span className={styles.heroAccent}>help you</span> today?
                  </div>
                  <div className={styles.chatEmptySub}>
                    {micEnabled
                      ? `${miraName} is listening · speak anytime`
                      : `Tap anywhere to start speaking`}
                  </div>
                </div>
              )}
              {messages.map(msg =>
                msg.role === 'widget'
                  ? <ChatWidget key={msg.id} content={msg.data} />
                  : (
                    <div
                      key={msg.id}
                      className={msg.role === 'mira' ? styles.msgMira : styles.msgUser}
                    >
                      {msg.text}
                    </div>
                  )
              )}
              <div ref={chatBottomRef} />
            </div>
          </div>

          {/* ── Compact 3 suggestion chips (lifted slightly) ── */}
          <div className={styles.chipsRow}>
            {SUGGESTIONS.map(({ icon, label, text }) => (
              <button
                key={label}
                className={styles.chipSmall}
                onClick={() => handleChip(text)}
              >
                <Ic s={12} c={ICONS[icon]} />
                {label}
              </button>
            ))}
          </div>

          {/* ── Live status indicator between chips and mic button ── */}
          <div className={styles.liveStatusBar}>
            <span className={`${styles.liveDot} ${
              aiState === 'speaking'  ? styles.dotSpeaking  :
              aiState === 'thinking'  ? styles.dotThinking  :
              aiState === 'listening' ? styles.dotListening : styles.dotIdle
            }`} />
            <span>
              {aiState === 'speaking'
                ? `${miraName} is speaking`
                : aiState === 'thinking'
                ? `${miraName} is handling your request…`
                : aiState === 'listening'
                ? `${miraName} is listening`
                : aiState === 'connecting'
                ? 'Connecting…'
                : 'Tap mic to start live conversation'}
            </span>
          </div>

        </div>
      )}

      {/* ── SERVICES TAB ── */}
      {tab === 'services' && (
        <div className={styles.fullTab}>
          <div className={styles.tabScrollArea}>
            <ServicesScreen
              config={config}
              onAskMira={(name) => {
                setTab('mira')
                setTimeout(() => handleChip(`Tell me about ${name}`), 200)
              }}
            />
          </div>
        </div>
      )}

      {/* ── REQUESTS TAB ── */}
      {tab === 'requests' && (
        <div className={styles.fullTab}>
          <div className={styles.tabScrollArea}>
            <RequestsScreen hotelId={HOTEL_ID} sessionId={session?.sessionId} roomToken={ROOM_TOKEN} />
          </div>
        </div>
      )}

      {/* ── EXPLORE TAB (Qloo Taste AI) ── */}
      {tab === 'explore' && (
        <div className={styles.fullTab}>
          <div className={styles.tabScrollArea}>
            <ExploreScreen
              hotelId={HOTEL_ID}
              roomNumber={ROOM_NUMBER}
              roomToken={ROOM_TOKEN}
              onAskMira={(title) => {
                setTab('mira')
                setTimeout(() => handleChip(`Tell me about ${title}`), 200)
              }}
            />
          </div>
        </div>
      )}

      {/* ════════════════════════ BOTTOM NAV ════════════════════════ */}
      <nav className={styles.bottomNav}>

        {/* Explore (Qloo Taste AI) */}
        <button
          className={`${styles.navItem} ${tab === 'explore' ? styles.navActive : ''}`}
          onClick={() => setTab('explore')}
        >
          <div className={styles.navIcon}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
          </div>
          <span>Explore</span>
        </button>

        {/* Mira (center) — 3 color modes: green speaking, red listening, purple idle */}
        <button
          className={`${styles.navMira} ${tab === 'mira' ? styles.navMiraActive : ''}`}
          onClick={() => {
            if (tab !== 'mira') setTab('mira')
            else activate()
          }}
          aria-label="Mira"
        >
          <div className={`${styles.navMiraOrb} ${
            aiState === 'listening' ? styles.orbListening :
            aiState === 'speaking'  ? styles.orbSpeaking  : ''
          }`}>
            <Ic s={24} c={ICONS.mic} />
          </div>
          <span className={styles.navMiraLabel}>Mira</span>
        </button>

        {/* Services */}
        <button
          className={`${styles.navItem} ${tab === 'services' ? styles.navActive : ''}`}
          onClick={() => setTab('services')}
        >
          <div className={styles.navIcon}>
            <Ic s={22} c={ICONS.grid} />
          </div>
          <span>Services</span>
        </button>

      </nav>
    </div>
  )
}
