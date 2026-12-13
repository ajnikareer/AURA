import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import s from './About.module.css'

const SECTIONS = [
  { id: 'about',     label: 'About AURA' },
  { id: 'modules',   label: 'AURA Modules' },
  { id: 'technical', label: 'Technical Details' },
  { id: 'economics', label: 'Unit Economics' },
  { id: 'journey',   label: 'Build Journey & Demo' },
]

const TOP_FEATURES = [
  {
    title: 'Zero-CAPEX QR-Launched Hospitality OS (₹0 Hardware)',
    built: 'Replaces ₹15,000+/room tablets and $800+/mo Western SaaS with a zero-install Guest PWA launched from a room QR, starting at ₹1,499/mo.',
    verify: 'Scan any Room QR from Admin -> Rooms or click Launch Judge Demo (Room 304).',
    feedback: false,
  },
  {
    title: 'Sub-500ms 1-Hop Gemini 4 Live Voice',
    built: 'gemini-4-live with thinking_level: MINIMAL, silence_duration_ms: 200, 1-hop Ephemeral Token (POST /api/guest/live-token), and 300s in-memory staff cache.',
    verify: 'Guest PWA header displays a live TTFB pill (green below 500ms) on every voice turn.',
    feedback: true,
  },
  {
    title: 'Instant <1ms Barge-In & Noisy-Room Resilience',
    built: 'Server START_OF_ACTIVITY_INTERRUPTS VAD, <1ms WebAudio playback kill, turnEpochRef stale-tool cancellation, WebRTC noise suppression, and 0.05 RMS bleed gating.',
    verify: 'Interrupt Mira mid-sentence in Guest PWA with ambient background noise — audio cuts instantly and the new intent executes.',
    feedback: true,
  },
  {
    title: 'Code-Switched Indic Fluency + Session Language Lock',
    built: 'Native support and session language-lock across Hindi, Hinglish, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, Punjabi, and English.',
    verify: 'Speak Hinglish or Hindi to Mira; she replies and stays locked in that language across all follow-up turns.',
    feedback: true,
  },
  {
    title: 'Compound Multi-Intent Splitting + Smart Dept Routing',
    built: 'One sentence ("Jain Paneer Tikka + 2 towels + AC slow") splits simultaneously into Kitchen KOT, F&B delivery, Housekeeping, and Maintenance tickets.',
    verify: 'Speak a multi-part request in Guest PWA and watch Staff, KDS, and Admin update in real time.',
    feedback: false,
  },
  {
    title: '1-Click Gemini Vision Property Onboarding',
    built: 'Upload photos or PDFs of printed menus, services, 30-room legends, or staff rosters — Gemini extracts structured JSON and provisions Staff logins automatically.',
    verify: 'Open Menu, Services, Rooms, or Staff in Admin -> click AI Import and upload a sample card.',
    feedback: false,
  },
  {
    title: 'Strict Cryptographic Room-JWT Isolation',
    built: '_resolve_room_identity verifies signed Room JWTs (verify_room_token), binds hotel_id & room_id from token claims (ignoring LLM room args), and logs tampered attempts.',
    verify: 'Scan a Room QR from Admin -> Rooms; spoken attempts to order for another room stay locked to the QR room.',
    feedback: true,
  },
  {
    title: 'Live KDS + Multi-POS Schema Translation',
    built: 'Real-time KDS with dietary badges (Jain, No O/G), SLA timers, 86 Out-of-Stock sync, Raw Payload Inspector (Petpooja & Square JSON), and Posist/Simphony adapters.',
    verify: 'Place a food order and click Inspect Payload on the ticket in AURA Kitchen.',
    feedback: true,
  },
  {
    title: 'Qloo Taste AI Cultural Concierge (Explore Tab)',
    built: 'Turns every guest\'s room orders and dietary preferences into personalized local dining picks, evening city itineraries, ambient vibe suggestions, and 1-tap Ask Mira in-hotel upsells (spa, drinks, tours) — running outside the voice loop so <500ms voice speed stays untouched.',
    verify: 'Tap Explore in the Guest PWA bottom bar after placing an order, switch mood chips, and tap Ask Mira on any pairing.',
    feedback: false,
  },
  {
    title: 'Proactive Ops Intelligence (Handover, Maintenance, Sentiment & Bill)',
    built: '2-second AI Shift Handover Briefs, Preventive Maintenance Alerts, Session Sentiment badges, AURA Command Q&A, and voice Bill Preview (get_bill_preview).',
    verify: 'Tap Shift Handover in Staff App or ask Mira "Mera bill kitna hua?" in Guest PWA.',
    feedback: false,
  },
]

export default function About({ standalone = false, darkMode = false, setDarkMode }) {
  const [activeSec, setActiveSec] = useState('about')
  const [showFeedback, setShowFeedback] = useState(false)

  // Interactive ROI calculator state
  const [rooms, setRooms] = useState(50)
  const [occ, setOcc]     = useState(70)
  const [fnb, setFnb]     = useState(600)

  const occRooms = Math.round((rooms * occ) / 100)
  const fbLift   = Math.round(occRooms * fnb * 30 * 0.12)
  const staffSave = Math.min(12000, Math.max(6000, rooms * 150))
  const price    = rooms > 75 ? 5999 : rooms > 25 ? 2999 : 1499
  const netGain  = fbLift + staffSave - price
  const roiMult  = ((fbLift + staffSave) / price).toFixed(1)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY + 140
      let current = 'about'
      for (const sec of SECTIONS) {
        const el = document.getElementById(sec.id)
        if (el && el.offsetTop <= y) current = sec.id
      }
      setActiveSec(current)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const scrollTo = (id) => {
    setActiveSec(id)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className={standalone ? s.standaloneWrap : s.wrap}>
      {/* Sticky Single-Page Header */}
      <header className={s.topbar}>
        <div className={s.brand}>
          <svg width="34" height="34" viewBox="0 0 36 36" fill="none" style={{ flexShrink: 0 }}>
            <defs>
              <linearGradient id="auraDocsGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6D28D9" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="10" fill="url(#auraDocsGrad)" />
            <path d="M11 26L18 10L25 26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.5 21H22.5" stroke="#EDE9FE" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="7.2" r="1.6" fill="#FDE68A" />
          </svg>
          <div>
            <div className={s.brandTitle}>AURA Docs</div>
            <div className={s.brandSub}>Architecture &amp; Product Guide</div>
          </div>
        </div>

        <nav className={s.navPills}>
          {SECTIONS.map(sec => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollTo(sec.id)}
              className={`${s.navPill} ${activeSec === sec.id ? s.navPillActive : ''}`}
            >
              {sec.label}
            </button>
          ))}
        </nav>

        <div className={s.topActions}>
          <Link to="/testing" className={s.btnGhost}>Testing Docs</Link>
          {setDarkMode && (
            <button type="button" className={s.btnGhost} onClick={() => setDarkMode(d => !d)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {darkMode ? (
                  <>
                    <circle cx="12" cy="12" r="5" />
                    <line x1="12" y1="1" x2="12" y2="3" />
                    <line x1="12" y1="21" x2="12" y2="23" />
                    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                    <line x1="1" y1="12" x2="3" y2="12" />
                    <line x1="21" y1="12" x2="23" y2="12" />
                  </>
                ) : (
                  <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                )}
              </svg>
              {darkMode ? 'Light' : 'Dark'}
            </button>
          )}
          {standalone ? (
            <Link to="/" className={s.btnPrimary}>Back to Sign In</Link>
          ) : (
            <Link to="/guest-requests" className={s.btnPrimary}>Live Requests</Link>
          )}
        </div>
      </header>

      <div className={s.container}>

        {/* ══════════════ 1. ABOUT AURA ══════════════ */}
        <section className={s.sec} id="about">
          <div className={s.bento}>
            <div className={`${s.card} ${s.heroCard} ${s.col7}`}>
              <div className={s.eyebrowPill}>Built with Google Gemini 4 Live · Cloud Run · Firebase</div>
              <h1 className={s.heroH1}>Zero-CAPEX Voice AI Hospitality Operating System</h1>
              <p className={s.heroP}>
                AURA turns every guest smartphone into a room-locked, multilingual AI concierge with a single QR scan —
                eliminating expensive in-room tablets while connecting Guests, Staff, Kitchen (KDS), and Admin in real time under 500ms.
              </p>
            </div>

            <div className={s.col5}>
              <div className={s.statStack}>
                <div className={s.statBox}><div className={s.statNum}>₹0</div><div className={s.statLbl}>In-room hardware CAPEX vs ₹15k+/room tablets</div></div>
                <div className={s.statBox}><div className={s.statNum}>&lt; 500ms</div><div className={s.statLbl}>1-Hop Direct Edge voice response</div></div>
                <div className={s.statBox}><div className={s.statNum}>13 → 30+</div><div className={s.statLbl}>MCP tools powering 30+ hospitality ops</div></div>
                <div className={s.statBox}><div className={s.statNum}>₹1,499+</div><div className={s.statLbl}>India-first SaaS · ~72% gross margin</div></div>
              </div>
            </div>

            <div className={`${s.card} ${s.col6}`} style={{ borderTop: '3px solid #D97706' }}>
              <div className={s.cardHead}>
                <div className={s.iconBadge}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" /><path d="M12 8v4l3 3" />
                  </svg>
                </div>
                <span className={`${s.chip} ${s.chipGold}`}>15,000+ Underserved Hotels</span>
              </div>
              <h3 className={s.cardTitle}>The Opportunity</h3>
              <p className={s.desc}>
                Mid-segment and independent 3–5 star hotels still run on manual room phones while only luxury chains afford costly branded tablet suites.
              </p>
              <ul className={s.cleanList}>
                <li><strong>High Hardware Barrier:</strong> In-room tablets and smart speakers cost $150–$300/room upfront plus Western SaaS fees ($800+/mo).</li>
                <li><strong>Guest &amp; Language Friction:</strong> Clunky IVRs lose F&amp;B upsells and fail Hinglish and regional Indic speakers.</li>
                <li><strong>Operational Blind Spots:</strong> Missed dietary notes (<em>Jain / Kam Mirchi</em>), no live stay-bill visibility, and no recurring fault alerts.</li>
                <li><strong>Slow Onboarding:</strong> Typing 80+ menu items, room categories, and staff rosters manually takes days.</li>
              </ul>
            </div>

            <div className={`${s.card} ${s.col6}`} style={{ borderTop: '3px solid #7C3AED' }}>
              <div className={s.cardHead}>
                <div className={s.iconBadge}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </div>
                <span className={`${s.chip} ${s.chipGreen}`}>Zero-CAPEX · Gemini-Native OS</span>
              </div>
              <h3 className={s.cardTitle}>The AURA Solution</h3>
              <p className={s.desc}>
                One room QR scan launches a zero-login, voice-first Hospitality OS connecting Guest, Admin, Staff, and Kitchen in real time.
              </p>
              <ul className={s.cleanList}>
                <li><strong>Sub-500ms Indic Voice:</strong> 1-hop Gemini 4 Live voice with language lock, compound multi-intent splitting, voice <strong>Bill Preview</strong>, and <strong>DND</strong>.</li>
                <li><strong>AI Onboarding &amp; Command:</strong> Gemini Vision auto-imports menus, services, rooms, and staff from photos/PDFs; <strong>AURA Command</strong> answers manager Q&amp;As.</li>
                <li><strong>Proactive Ops Intelligence:</strong> Smart department routing, <strong>AI Shift Handover Briefs</strong>, <strong>Preventive Maintenance Alerts</strong>, and <strong>Session Sentiment</strong>.</li>
                <li><strong>Indian POS &amp; Pricing:</strong> Non-blocking Petpooja / Posist / Square / Simphony sync at ₹1,499–₹5,999/mo (~25x+ hotel ROI).</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ══════════════ 2. AURA MODULES ══════════════ */}
        <section className={s.sec} id="modules">
          <div className={s.secHead}>
            <div>
              <div className={s.secEyebrow}>Complete Product Suite</div>
              <h2 className={s.secTitle}>AURA Modules — Every App &amp; Feature</h2>
            </div>
            <p className={s.secSub}>Four purpose-built applications sharing one real-time Firestore state and MCP backend.</p>
          </div>

          <div className={s.bento}>
            {/* Guest PWA */}
            <div className={`${s.card} ${s.col12}`}>
              <div className={s.appHeader}>
                <div className={s.appTitleWrap}>
                  <div className={s.iconBadge}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                      <path d="M19 10v2a7 7 0 01-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" />
                    </svg>
                  </div>
                  <div>
                    <h3 className={s.cardTitle}>1. AURA Guest PWA (Concierge)</h3>
                    <p className={s.desc}>Zero-install, zero-login mobile web app launched via signed Room QR or stateless Judge Demo.</p>
                  </div>
                </div>
                <span className={`${s.chip} ${s.chipGreen}`}>Guest-Facing</span>
              </div>
              <div className={s.featGrid}>
                <div className={s.featBox}><div className={s.featTop}><strong>QR-Locked Onboarding &amp; Judge Demo</strong><span className={s.badgeV1}>V1</span></div><span>Room QR mints a scoped Room JWT. Includes stateless &ldquo;Launch Judge Demo (Room 304)&rdquo; (?demo=1) skipping localStorage.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Continuous 2-Mode Voice Orb</strong><span className={s.badgeV1}>V1</span></div><span>Hands-free full-duplex conversation: Green = Mira speaking, Red = listening, with instant WebRTC barge-in.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Name + Language Selection Lock</strong><span className={s.badgeV1}>V1</span></div><span>Asks guest name and preferred language upfront (English, Hindi, Hinglish, Marathi, Tamil, etc.) and locks for the stay.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Compound Multi-Intent Splitting</strong><span className={s.badgeV1}>V1</span></div><span>One sentence (&ldquo;Jain Paneer Tikka + 2 extra towels&rdquo;) triggers food order, F&amp;B delivery, and housekeeping in one turn.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Voice Bill Preview (get_bill_preview)</strong><span className={s.badgeV2}>V2</span></div><span>Guests ask &ldquo;What&apos;s my bill?&rdquo; — Mira reads itemized Room Dining &amp; Spa totals and renders a live Bill Preview card.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Rich Interactive Chat Widgets</strong><span className={s.badgeV1}>V1</span></div><span>Renders inline Menu, Spa slots, Order Confirmed, Ticket Created, and Bill Preview cards + Quick Chips.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Top-Bar Live Requests (4-Step Tracker)</strong><span className={s.badgeV1}>V1</span></div><span>Real-time Room Dining progress (Received → Preparing → Ready → Delivered) + service tickets via top-bar notification icon.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Explore Tab · Qloo Taste AI</strong><span className={s.badgeV2}>V2</span></div><span>Decoupled cultural concierge curating local dining, evening city plans, ambient vibe, and 1-tap Ask Mira hotel pairings.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Services Directory &amp; Voice DND</strong><span className={s.badgeV1}>V1</span></div><span>Browse hotel amenities/spa/dining and toggle Do Not Disturb by voice (blocks housekeeping dispatch server-side).</span></div>
              </div>
            </div>

            {/* Admin */}
            <div className={`${s.card} ${s.col12}`}>
              <div className={s.appHeader}>
                <div className={s.appTitleWrap}>
                  <div className={s.iconBadge}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M9 21V9" />
                    </svg>
                  </div>
                  <div>
                    <h3 className={s.cardTitle}>2. AURA Admin (Operations Console)</h3>
                    <p className={s.desc}>Full hotel command center for live requests, AI onboarding, inventory, QRs, staff, sentiment, and analytics.</p>
                  </div>
                </div>
                <span className={s.chip}>Management</span>
              </div>
              <div className={s.featGrid}>
                <div className={s.featBox}><div className={s.featTop}><strong>AI Photo / PDF Onboarding</strong><span className={s.badgeV2}>V2</span></div><span>Upload a photo or PDF of printed menus, services, rooms, or staff rosters — Gemini Vision extracts structured data for 1-click import.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Smart Department Routing &amp; Filters</strong><span className={s.badgeV2}>V2</span></div><span>Every request is auto-classified by department (F&amp;B, Housekeeping, Maintenance, Spa, Front Desk, Concierge) with filter chips.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>AURA Command (Admin AI Assistant)</strong><span className={s.badgeV2}>V2</span></div><span>Floating conversational AI over live Firestore data — ask &ldquo;How many orders today?&rdquo; or &ldquo;Which staff are busy?&rdquo; in plain English.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Preventive Maintenance Alerts</strong><span className={s.badgeV2}>V2</span></div><span>Scans ticket patterns for recurring room issues (2+ same keyword or 3+ room issues) and surfaces Gemini inspection advisories.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Session Sentiment &amp; Alerts</strong><span className={s.badgeV2}>V2</span></div><span>AI summarizes guest voice sessions into Positive / Neutral / Frustrated with real-time alert banners for frustrated guests.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Live Guest Requests &amp; SLA Feed</strong><span className={s.badgeV1}>V1</span></div><span>Real-time unified stream of staff-assigned tickets and Kitchen KDS order cards (&ldquo;Kitchen&rdquo; pill), search &amp; SLA breach alerts.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Rooms, Categories &amp; Bulk QRs</strong><span className={s.badgeV1}>V1</span></div><span>Manage room categories &amp; 21+ rooms with individual and 1-click bulk printable signed Room QR codes.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Staff Auth, Menu &amp; Analytics</strong><span className={s.badgeV1}>V1</span></div><span>Auto-provisions Firebase Auth accounts + WhatsApp modal, live Free/Busy sidebar, Menu/Services CRUD, and Analytics.</span></div>
              </div>
            </div>

            {/* Staff */}
            <div className={`${s.card} ${s.col6}`}>
              <div className={s.appHeader}>
                <div className={s.appTitleWrap}>
                  <div className={s.iconBadge}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
                    </svg>
                  </div>
                  <div>
                    <h3 className={s.cardTitle}>3. AURA Staff (Mobile App)</h3>
                    <p className={s.desc}>420px mobile-first runner &amp; service app.</p>
                  </div>
                </div>
                <span className={s.chip}>Field Ops</span>
              </div>
              <div className={s.featGrid}>
                <div className={s.featBox}><div className={s.featTop}><strong>Tasks Tab &amp; Ticket Detail</strong><span className={s.badgeV1}>V1</span></div><span>Filter All / Open / In Progress / Resolved; SLA breach banners; Start, Escalate, or Resolve tasks.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>AI Shift Handover Brief</strong><span className={s.badgeV2}>V2</span></div><span>One-tap Gemini supervisor summary of pending/completed tasks, urgent items, and watch rooms in 2 seconds.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Room Dining Sync Tab</strong><span className={s.badgeV1}>V1</span></div><span>Tracks KDS prep status live (Received → Preparing → Ready → Delivering → Delivered).</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Multi-Task Auto-Release</strong><span className={s.badgeV1}>V1</span></div><span>Staff stay Busy across multiple tasks and flip back to Free only when 0 active tasks remain.</span></div>
              </div>
            </div>

            {/* KDS */}
            <div className={`${s.card} ${s.col6}`}>
              <div className={s.appHeader}>
                <div className={s.appTitleWrap}>
                  <div className={s.iconBadge}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 22c4-2 8-6 8-12 0-2-1-3-2-4l-3 2c-1-2-2-4-3-5-1 1-2 3-3 5l-3-2c-1 1-2 2-2 4 0 6 4 10 8 12z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className={s.cardTitle}>4. AURA Kitchen (KDS)</h3>
                    <p className={s.desc}>Real-time KOT queue &amp; POS payload inspector.</p>
                  </div>
                </div>
                <span className={`${s.chip} ${s.chipGold}`}>Kitchen</span>
              </div>
              <div className={s.featGrid}>
                <div className={s.featBox}><div className={s.featTop}><strong>3-Column KOT Cards &amp; SLA</strong><span className={s.badgeV1}>V1</span></div><span>Live elapsed timers color-coded Green → Yellow → Red with auto-authenticated kitchen session.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Dietary &amp; Allergen Badges</strong><span className={s.badgeV1}>V1</span></div><span>Server-extracted Jain, No Onion No Garlic, Vegan, and spice-level safety badges on every KOT.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>POS Payload Inspector</strong><span className={s.badgeV1}>V1</span></div><span>Inspect live translated Petpooja /save_order &amp; Square /v2/orders JSON payloads per order.</span></div>
                <div className={s.featBox}><div className={s.featTop}><strong>Item Bump &amp; 86 Out-of-Stock</strong><span className={s.badgeV1}>V1</span></div><span>Check off items, click Mark Ready, or mark items 86/OOS so Mira stops accepting orders instantly.</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════ 3. TECHNICAL DETAILS ══════════════ */}
        <section className={s.sec} id="technical">
          <div className={s.secHead}>
            <div>
              <div className={s.secEyebrow}>Engineering &amp; Security</div>
              <h2 className={s.secTitle}>Technical Details — Architecture, Stack &amp; MCP</h2>
            </div>
            <p className={s.secSub}>Built for sub-500ms voice responsiveness, noisy hospitality environments, and strict multi-tenant room isolation.</p>
          </div>

          <div className={s.bento}>
            <div className={`${s.card} ${s.col12}`}>
              <div className={s.cardHead}>
                <h3 className={s.cardTitle}>End-to-End 1-Hop Signal &amp; Data Flow</h3>
                <span className={`${s.chip} ${s.chipGreen}`}>HS256 Room-JWT Enforced</span>
              </div>
              <div className={s.pipeline}>
                <div className={s.pipeNode}><div className={s.pipeStep}>Step 01</div><div className={s.pipeTitle}>Guest PWA</div><div className={s.pipeSub}>16kHz PCM mic + WebRTC AEC/NS/AGC + Room JWT</div></div>
                <div className={s.pipeNode}><div className={s.pipeStep}>Step 02</div><div className={s.pipeTitle}>Gemini 4 Live</div><div className={s.pipeSub}>Direct Edge WS via Ephemeral Token · &lt;500ms · Indic</div></div>
                <div className={s.pipeNode}><div className={s.pipeStep}>Step 03</div><div className={s.pipeTitle}>FastAPI + MCP</div><div className={s.pipeSub}>13 tools → 30+ ops · Menu enrich · POS async</div></div>
                <div className={s.pipeNode}><div className={s.pipeStep}>Step 04</div><div className={s.pipeTitle}>Cloud Firestore</div><div className={s.pipeSub}>Multi-tenant DB + Security Rules + 300s memory cache</div></div>
                <div className={s.pipeNode}><div className={s.pipeStep}>Step 05</div><div className={s.pipeTitle}>Live Ops Apps</div><div className={s.pipeSub}>Admin SLA · Staff Tasks · Kitchen KDS + POS JSON</div></div>
              </div>
            </div>

            <div className={`${s.card} ${s.col12}`}>
              <div className={s.cardHead}>
                <h3 className={s.cardTitle}>Full Technology Stack</h3>
                <span className={s.chip}>Production Cloud Run</span>
              </div>
              <div className={s.stackList}>
                <div className={s.stackBox}><div className={s.stackCat}>Voice &amp; Multimodal AI</div><div className={s.stackVal}>models/gemini-4-live (Ephemeral Tokens, thinking_level: MINIMAL, 200ms VAD) + Gemini 2.5 Flash (Vision Onboarding, Admin Q&amp;A, Handover, Sentiment)</div></div>
                <div className={s.stackBox}><div className={s.stackCat}>Backend &amp; MCP</div><div className={s.stackVal}>Python 3.12 · FastAPI · google-genai SDK · Unified 13-Tool MCP Server · 300s Hotel/Menu/Staff Cache</div></div>
                <div className={s.stackBox}><div className={s.stackCat}>Frontend Apps</div><div className={s.stackVal}>React 18 · Vite + Workbox PWA (Guest, Admin, KDS) · Expo / React Native Web (Staff)</div></div>
                <div className={s.stackBox}><div className={s.stackCat}>Cloud, Auth &amp; POS</div><div className={s.stackVal}>Google Cloud Run · Cloud Firestore · Firebase Auth + Custom Claims · Room JWT · Petpooja/Square/Posist/Simphony</div></div>
              </div>
            </div>

            <div className={`${s.card} ${s.col12}`}>
              <div className={s.cardHead}>
                <div>
                  <h3 className={s.cardTitle}>AURA MCP Server — 13 Parameterized Tools → 30+ Hospitality Operations</h3>
                  <p className={s.desc}>Compact tool schema keeps Gemini 4 Live selection under 500ms while multi-type dispatchers handle 30+ distinct hotel workflows.</p>
                </div>
                <span className={s.chip}>backend/mcp_server.py</span>
              </div>
              <div className={s.mcpGrid}>
                <div className={s.mcpPill}><div className={s.mcpName}>get_menu</div><div className={s.mcpDesc}>Live F&amp;B items, pricing &amp; 86/OOS status</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>place_order (3-way)</div><div className={s.mcpDesc}>KDS KOT + Staff F&amp;B ticket + async POS</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>get_my_status</div><div className={s.mcpDesc}>Live order prep &amp; ticket ETAs</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>get_spa_availability</div><div className={s.mcpDesc}>Spa treatments, pricing &amp; open slots</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>book_spa</div><div className={s.mcpDesc}>Confirm spa slot &amp; notify wellness desk</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>raise_housekeeping_ticket (5 types)</div><div className={s.mcpDesc}>Housekeeping, maintenance, amenity, complaint, other</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>book_concierge_service (7 ops)</div><div className={s.mcpDesc}>Cab, airport, laundry, wakeup, luggage, dining, other</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>set_dnd</div><div className={s.mcpDesc}>Voice Do Not Disturb + server ticket block</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>get_hotel_info</div><div className={s.mcpDesc}>WiFi, pool, gym, breakfast &amp; hotel hours</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>request_checkout (2 modes)</div><div className={s.mcpDesc}>Express checkout &amp; late checkout request</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>emergency_escalate (5 alerts)</div><div className={s.mcpDesc}>Medical, fire, security, injury, critical alert</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>remember_guest_name</div><div className={s.mcpDesc}>Personalizes stay &amp; guest header</div></div>
                <div className={s.mcpPill}><div className={s.mcpName}>get_bill_preview</div><div className={s.mcpDesc}>Itemized stay bill &amp; live chat card</div></div>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════ 4. UNIT ECONOMICS ══════════════ */}
        <section className={s.sec} id="economics">
          <div className={s.secHead}>
            <div>
              <div className={s.secEyebrow}>Affordable India-First SaaS</div>
              <h2 className={s.secTitle}>Unit Economics, Break-Even &amp; Profitability</h2>
            </div>
            <p className={s.secSub}>Priced at ~20% of legacy branded hotel software so mid-segment properties adopt instantly with ~25x+ ROI, while AURA stays profitable at ~72% gross margin.</p>
          </div>

          <div className={s.bento}>
            <div className={`${s.card} ${s.col6}`}>
              <div className={s.cardHead}>
                <div>
                  <h3 className={s.cardTitle}>Interactive Hotel ROI Estimator</h3>
                  <p className={s.desc}>Shows how much extra monthly revenue &amp; labor savings a hotel earns vs. AURA&apos;s subscription cost.</p>
                </div>
                <span className={`${s.chip} ${s.chipGreen}`}>Live Calculator</span>
              </div>
              <div className={s.sliderRow}>
                <div className={s.sliderTop}><span>Hotel Rooms</span><span className={s.sliderVal}>{rooms}</span></div>
                <input className={s.rangeInput} type="range" min="15" max="200" value={rooms} onChange={e => setRooms(+e.target.value)} />
              </div>
              <div className={s.sliderRow}>
                <div className={s.sliderTop}><span>Average Occupancy</span><span className={s.sliderVal}>{occ}%</span></div>
                <input className={s.rangeInput} type="range" min="30" max="95" value={occ} onChange={e => setOcc(+e.target.value)} />
              </div>
              <div className={s.sliderRow}>
                <div className={s.sliderTop}><span>Avg F&amp;B Spend / Room / Night</span><span className={s.sliderVal}>₹{fnb}</span></div>
                <input className={s.rangeInput} type="range" min="200" max="2000" step="50" value={fnb} onChange={e => setFnb(+e.target.value)} />
              </div>
              <div className={s.tierGrid}>
                <div className={s.tierMini}><strong>+12% F&amp;B Uplift</strong><div className={s.tierPrice} style={{ fontSize: 15 }}>+₹{fbLift.toLocaleString('en-IN')}</div><span>AI ordering &amp; upsells</span></div>
                <div className={s.tierMini}><strong>Staff Time Saved</strong><div className={s.tierPrice} style={{ fontSize: 15 }}>+₹{staffSave.toLocaleString('en-IN')}</div><span>40–60 fewer calls/day</span></div>
                <div className={s.tierMini}><strong>Net Monthly Gain</strong><div className={s.tierPrice} style={{ fontSize: 15, color: '#059669' }}>+₹{netGain.toLocaleString('en-IN')}</div><span>After AURA fee</span></div>
              </div>
              <div className={s.roiBig}>
                <div className={s.roiVal}>{roiMult}x</div>
                <div className={s.roiLbl}>For every ₹1 spent on AURA (₹{price.toLocaleString('en-IN')}/mo), the hotel gains ₹{roiMult} in value</div>
              </div>
            </div>

            <div className={`${s.card} ${s.col6}`}>
              <div className={s.cardHead}>
                <h3 className={s.cardTitle}>India-First Pricing &amp; SaaS Margins</h3>
                <span className={s.chip}>~72% Gross Margin</span>
              </div>
              <div className={s.tierGrid} style={{ marginTop: 0, marginBottom: 12 }}>
                <div className={s.tierMini}><strong>Starter (≤25 rms)</strong><div className={s.tierPrice}>₹1,499/mo</div><span>Infra ₹450 · Profit ₹1,049 (70%)</span></div>
                <div className={s.tierMini} style={{ borderColor: 'var(--primary)' }}><strong>Growth (26–75 rms)</strong><div className={s.tierPrice}>₹2,999/mo</div><span>Infra ₹850 · Profit ₹2,149 (72%)</span></div>
                <div className={s.tierMini}><strong>Resort (76–200 rms)</strong><div className={s.tierPrice}>₹5,999/mo</div><span>Infra ₹1,650 · Profit ₹4,349 (73%)</span></div>
              </div>
              <div className={s.statStack} style={{ height: 'auto' }}>
                <div className={s.statBox}><div className={s.statNum}>₹3–5L</div><div className={s.statLbl}>Initial Startup Capital needed (remote team + QR kits + Cloud credits)</div></div>
                <div className={s.statBox}><div className={s.statNum}>70 Props</div><div className={s.statLbl}>Break-even at ₹1.5L/mo burn (Month 8–9)</div></div>
                <div className={s.statBox}><div className={s.statNum}>14x</div><div className={s.statLbl}>LTV : CAC (₹64k LTV · ₹4.5k CAC · 2.1 mo payback)</div></div>
                <div className={s.statBox}><div className={s.statNum}>₹1,800 Cr</div><div className={s.statLbl}>India TAM (15,000 3–5★ hotels)</div></div>
              </div>
            </div>

            <div className={`${s.card} ${s.col12}`}>
              <div className={s.cardHead}>
                <h3 className={s.cardTitle}>3-Year Revenue, Break-Even &amp; EBITDA Projection</h3>
                <span className={`${s.chip} ${s.chipGreen}`}>Profitable by Month 9</span>
              </div>
              <div className={s.tierGrid}>
                <div className={s.tierMini}>
                  <strong>Year 1 · Seed &amp; Break-Even</strong>
                  <div className={s.tierPrice}>₹21.6L ARR</div>
                  <span>60 properties · Gross Profit ₹15.5L (72%) · Fixed Burn ₹19.5L · Net -₹4L (Break-even at 70 props)</span>
                </div>
                <div className={s.tierMini}>
                  <strong>Year 2 · Regional Scale</strong>
                  <div className={s.tierPrice}>₹1.08 Cr ARR</div>
                  <span>300 properties · Gross Profit ₹79L (73%) · OpEx ₹51L · EBITDA ₹28L (26% margin)</span>
                </div>
                <div className={s.tierMini} style={{ borderColor: '#059669' }}>
                  <strong>Year 3 · India + SE Asia Chains</strong>
                  <div className={s.tierPrice}>₹3.60 Cr ARR</div>
                  <span>1,000 properties · Gross Profit ₹2.70 Cr (75%) · OpEx ₹1.35 Cr · EBITDA ₹1.35 Cr (37.5% margin)</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════ 5. BUILD JOURNEY & DEMO ══════════════ */}
        <section className={s.sec} id="journey">
          <div className={s.secHead}>
            <div>
              <div className={s.secEyebrow}>Iteration &amp; Judge Access</div>
              <h2 className={s.secTitle}>Build Journey &amp; Live Demo Guide</h2>
            </div>
            <p className={s.secSub}>Key architectural breakthroughs from live mobile testing, plus direct URLs &amp; credentials.</p>
          </div>

          <div className={s.bento}>
            <div className={`${s.card} ${s.col12}`}>
              <div className={s.timeline}>
                <div className={s.tlItem}><div className={s.tlTag}>Breakthrough 1</div><div><strong>2-Hop Proxy → 1-Hop Direct Edge Ephemeral Tokens</strong><p className={s.desc}>Eliminated the backend WebSocket audio relay hop, cutting voice latency from ~1.5–2s down to sub-500ms on models/gemini-4-live.</p></div></div>
                <div className={s.tlItem}><div className={s.tlTag}>Breakthrough 2</div><div><strong>Synchronous ~300ms MCP Tools + 300s In-Memory Cache</strong><p className={s.desc}>Resolved silent tool deadlocks and cached menus/staff in memory so Gemini always speaks grounded confirmations immediately.</p></div></div>
                <div className={s.tlItem}><div className={s.tlTag}>Breakthrough 3</div><div><strong>Zero-Login Guest Privacy via Room-JWT APIs</strong><p className={s.desc}>Replaced blocked client Firestore reads with Room-JWT-verified endpoints so guests track live orders with zero login.</p></div></div>
              </div>
            </div>

            <div className={`${s.card} ${s.col12}`}>
              <div className={s.cardHead}>
                <h3 className={s.cardTitle}>Live App URLs &amp; Demo Credentials</h3>
                <span className={`${s.chip} ${s.chipGreen}`}>Stateless Room 304 Available</span>
              </div>
              <div className={s.credGrid}>
                <div className={s.credBox}>
                  <strong>AURA Guest PWA</strong>
                  <a className={s.credUrl} href="https://aura-v2-guest-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">aura-v2-guest-633286673637.asia-south1.run.app</a>
                  <div className={s.credInfo}>No login needed · Room 304 Demo or Room QR.</div>
                </div>
                <div className={s.credBox}>
                  <strong>AURA Admin</strong>
                  <a className={s.credUrl} href="https://aura-v2-admin-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">aura-v2-admin-633286673637.asia-south1.run.app</a>
                  <div className={s.credInfo}>Email: admin@demo-hotel.com<br />Password: aura@2024</div>
                </div>
                <div className={s.credBox}>
                  <strong>AURA Staff</strong>
                  <a className={s.credUrl} href="https://aura-v2-staff-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">aura-v2-staff-633286673637.asia-south1.run.app</a>
                  <div className={s.credInfo}>Priya Nair: 9999999999 / Aura@2024<br />Ravi Verma: 9876543210 / Aura@2024</div>
                </div>
                <div className={s.credBox}>
                  <strong>AURA Kitchen (KDS)</strong>
                  <a className={s.credUrl} href="https://aura-v2-kds-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">aura-v2-kds-633286673637.asia-south1.run.app</a>
                  <div className={s.credInfo}>No login required (auto-authenticates).</div>
                </div>
              </div>
            </div>

            <div className={`${s.card} ${s.col12}`}>
              <div className={s.cardHead}>
                <h3 className={s.cardTitle}>Testing Guide — Two Ways to Try AURA</h3>
                <span className={s.chip}>Quick Start</span>
              </div>
              <div className={s.bento}>
                <div className={`${s.card} ${s.col6}`} style={{ background: 'var(--bg3)' }}>
                  <div className={s.cardHead}>
                    <h4 className={s.cardTitle} style={{ fontSize: 14 }}>Option 1 · Laptop Demo Room (No Setup)</h4>
                    <span className={`${s.chip} ${s.chipGreen}`}>Fastest</span>
                  </div>
                  <p className={s.desc}>
                    Open the <strong>Guest App URL</strong> in your laptop or mobile browser and click{' '}
                    <strong>&ldquo;Launch Judge Demo (Room 304)&rdquo;</strong>. It launches a fresh, stateless voice session
                    immediately so you can test Indic voice ordering, multi-intent splitting, and live Bill Preview right away.
                  </p>
                </div>
                <div className={`${s.card} ${s.col6}`} style={{ background: 'var(--bg3)' }}>
                  <div className={s.cardHead}>
                    <h4 className={s.cardTitle} style={{ fontSize: 14 }}>Option 2 · Real Room QR Scan Flow</h4>
                    <span className={s.chip}>Full Hotel Flow</span>
                  </div>
                  <p className={s.desc}>
                    Sign in to <strong>AURA Admin</strong> (<code>admin@demo-hotel.com</code> / <code>aura@2024</code>), open the{' '}
                    <strong>Rooms</strong> tab, select any room to view or print its signed <strong>QR code</strong>, and scan it
                    with your phone camera to launch a persistent, room-locked guest session.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

      </div>

      {/* Floating Top Features Button */}
      <button
        type="button"
        className={s.fabV2}
        onClick={() => setShowFeedback(true)}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
        Top Features of AURA
      </button>

      {/* Top Features Modal */}
      {showFeedback && (
        <div className={s.modalBackdrop} onClick={() => setShowFeedback(false)}>
          <div className={s.modalCard} onClick={e => e.stopPropagation()}>
            <div className={s.cardHead} style={{ marginBottom: 10 }}>
              <div>
                <h3 className={s.cardTitle} style={{ fontSize: 18 }}>Top 10 Features &amp; USPs of AURA</h3>
                <p className={s.desc} style={{ marginTop: 4 }}>
                  Core differentiators powering AURA — items marked <strong style={{ color: '#059669' }}>Feedback Implemented</strong> directly address the review team&apos;s technical feedback.
                </p>
              </div>
              <button type="button" className={s.btnGhost} onClick={() => setShowFeedback(false)}>
                Close
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
              {TOP_FEATURES.map((item, idx) => (
                <div key={idx} className={s.featBox} style={{ padding: '14px 16px' }}>
                  <div className={s.featTop}>
                    <div className={s.featTitle} style={{ fontSize: 13.5 }}>{idx + 1}. {item.title}</div>
                    {item.feedback && <span className={s.badgeV2}>Feedback Implemented</span>}
                  </div>
                  <p className={s.desc} style={{ fontSize: 12.2, marginTop: 4 }}>
                    <strong>Implementation:</strong> {item.built}
                  </p>
                  <p className={s.desc} style={{ fontSize: 12, marginTop: 4, color: 'var(--primary)' }}>
                    <strong>How to verify:</strong> {item.verify}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
