import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import s from './TestingDocs.module.css'

const SUITES = [
  {
    id: 'guest',
    title: 'Guest Voice & Onboarding',
    subtitle: 'QR-locked launch, stateless Judge Demo, sub-500ms Gemini 4 Live voice, language lock, and barge-in.',
    cases: [
      {
        id: 'TC-01',
        title: 'QR-Only Landing & Stateless Judge Demo (Room 304)',
        app: 'Guest PWA',
        steps: 'Open the Guest PWA without query params to see the QR-scan gate, then click "Launch Judge Demo (Room 304)".',
        expected: 'Opens Room 304 immediately with zero login. Refreshing or opening in another tab starts a clean session.',
      },
      {
        id: 'TC-02',
        title: 'Persistent Room QR Scan Flow',
        app: 'Admin + Guest PWA',
        steps: 'Open AURA Admin -> Rooms, open or print any Room QR code, and scan it on mobile.',
        expected: 'Guest PWA opens locked to that exact room with a signed Room JWT and preserves stay chat history.',
      },
      {
        id: 'TC-03',
        title: 'Name Capture & Preferred Language Lock',
        app: 'Guest PWA',
        steps: 'Wait for Mira\'s greeting asking for your name & language. Say: "My name is Narayan, let\'s speak in Hindi."',
        expected: 'Header updates to "Narayan", Mira responds in Hindi in <500ms, and stays in Hindi/Hinglish across all follow-up turns.',
      },
      {
        id: 'TC-04',
        title: 'Continuous 2-Mode Voice & Noisy Barge-In',
        app: 'Guest PWA',
        steps: 'While the orb is Green (Mira speaking), interrupt mid-sentence with a new request.',
        expected: 'Playback halts immediately, stale tool calls are dropped, and the orb switches to Red listening mode cleanly.',
      },
      {
        id: 'TC-05',
        title: 'Voice Bill Preview (Itemized Stay Total)',
        app: 'Guest PWA',
        steps: 'After placing an order or spa booking, ask: "What\'s my bill so far?" or "Mera bill kitna hua?".',
        expected: 'Mira reads back itemized Room Dining & Spa totals aloud and renders an interactive Bill Preview card in chat.',
      },
      {
        id: 'TC-06',
        title: 'Voice Do Not Disturb (DND) Server Block',
        app: 'Guest PWA + Backend',
        steps: 'Say "Turn on Do Not Disturb", then ask "Send extra towels to my room".',
        expected: 'DND activates on the room; housekeeping dispatch is blocked and Mira asks if you want to disable DND first.',
      },
      {
        id: 'TC-06B',
        title: 'Explore Tab (Qloo Taste AI) & 1-Tap Ask Mira',
        app: 'Guest PWA + Qloo API',
        steps: 'Tap Explore in the bottom-left nav bar, switch mood chips (Foodie/Heritage/Wellness/Evening), and tap "Ask Mira" on an in-hotel pairing.',
        expected: 'Displays Taste-Matched Dining, Evening Plan, Hotel Pairings, and Ambient Vibe; "Ask Mira" switches back to Mira and continues by voice.',
      },
    ],
  },
  {
    id: 'orders',
    title: 'Multi-Intent, KDS & POS',
    subtitle: 'Compound voice splitting, dietary badges, real-time Kitchen Display, POS JSON, and Guest Requests tracking.',
    cases: [
      {
        id: 'TC-07',
        title: 'Compound Multi-Intent Splitting (Hinglish)',
        app: 'Guest + KDS + Staff + Admin',
        steps: 'Say: "Ek Paneer Tikka bhej do, strictly Jain rakhna — no onion no garlic. Aur 2 extra towels bhi bhejwa do." (Confirm total if asked.)',
        expected: 'Single turn creates 1 KDS food order, 1 Staff F&B delivery ticket, and 1 Housekeeping towel ticket simultaneously.',
      },
      {
        id: 'TC-08',
        title: 'Indian Dietary & Allergen Badges on KDS',
        app: 'Kitchen KDS',
        steps: 'Inspect the newly created Paneer Tikka KOT card in AURA Kitchen (KDS).',
        expected: 'KOT card displays dish name, room number, color-coded SLA timer, and prominent JAIN / NO ONION NO GARLIC badges.',
      },
      {
        id: 'TC-09',
        title: 'Live POS Payload Inspector (Petpooja & Square)',
        app: 'Kitchen KDS',
        steps: 'Click "Inspect Payload" on any KOT card in AURA Kitchen and toggle between Petpooja and Square.',
        expected: 'Drawer displays valid, non-blocking translated JSON payloads for Petpooja /save_order and Square /v2/orders.',
      },
      {
        id: 'TC-10',
        title: 'KDS 86 / Out-of-Stock Instant Sync',
        app: 'Kitchen KDS + Guest PWA',
        steps: 'Click the "86" button on a menu item inside a KDS card, then ask Mira to order that item.',
        expected: 'Item is marked unavailable in Firestore; Mira apologizes and suggests available alternatives from the menu.',
      },
      {
        id: 'TC-11',
        title: 'Guest Live Requests Tab (4-Step Tracker)',
        app: 'Guest PWA + KDS + Staff',
        steps: 'Open the Requests tab in Guest PWA, then mark the order Preparing/Ready in KDS and Delivered in Staff.',
        expected: 'Guest Requests tab updates the 4-step progress bar (Received -> Preparing -> Ready -> Delivered) and ticket status.',
      },
      {
        id: 'TC-12',
        title: 'Services Directory, Spa Booking & Interactive Widgets',
        app: 'Guest PWA',
        steps: 'Open Services tab or ask Mira to show the menu / spa slots.',
        expected: 'Interactive Menu, Spa Slots, Order Confirmed, and Ticket Created cards render inline in chat.',
      },
    ],
  },
  {
    id: 'ai',
    title: 'Admin & Staff AI Intelligence',
    subtitle: 'AI Photo/PDF Onboarding, Smart Department Routing, AURA Command, Shift Handover, Maintenance & Sentiment.',
    cases: [
      {
        id: 'TC-13',
        title: 'AI Photo / PDF Onboarding (Menu, Services, Rooms, Staff)',
        app: 'AURA Admin',
        steps: 'Open Menu, Services, Rooms, or Staff tab -> click "AI Import" -> upload a printed menu/roster photo or PDF.',
        expected: 'Gemini Vision extracts structured items into an editable preview table; confirming writes to Firestore (and provisions Staff logins).',
      },
      {
        id: 'TC-14',
        title: 'Smart Inter-Department Routing & Admin Filters',
        app: 'AURA Admin',
        steps: 'Raise AC, towel, cab, and food requests via voice, then click department filter chips in Guest Requests.',
        expected: 'Each ticket is auto-tagged (Maintenance, Housekeeping, Concierge, F&B, Spa, Front Desk) and filters cleanly.',
      },
      {
        id: 'TC-15',
        title: 'AURA Command (Conversational Admin AI)',
        app: 'AURA Admin',
        steps: 'Click the floating purple sparkle button (bottom-right) and ask: "How many open requests today and who is busy?".',
        expected: 'AURA Command queries live Firestore data and answers conversationally in seconds.',
      },
      {
        id: 'TC-16',
        title: 'AI Shift Handover Brief',
        app: 'AURA Staff',
        steps: 'Log into AURA Staff and tap the Shift Handover clipboard icon in the top-right header.',
        expected: 'Modal opens with live Open/Resolved/Order counts, watch-room alerts, and a concise Gemini supervisor handover brief.',
      },
      {
        id: 'TC-17',
        title: 'Preventive Maintenance Pattern Alerts',
        app: 'AURA Admin',
        steps: 'Raise 2+ maintenance tickets with the same keyword (e.g., "AC not cooling") and refresh Guest Requests.',
        expected: 'Collapsible Preventive Maintenance banner appears above stats with severity badges and engineering recommendations.',
      },
      {
        id: 'TC-18',
        title: 'Guest Session Sentiment & Frustrated Alerts',
        app: 'AURA Admin',
        steps: 'Go to Admin -> Guests tab and click "Analyze Sentiment" on a room stay session.',
        expected: 'Displays Positive / Neutral / Frustrated badge + 1-line AI summary; Frustrated sessions trigger a red alert banner.',
      },
    ],
  },
  {
    id: 'ops',
    title: 'Staff, Admin CRUD & Security',
    subtitle: 'Multi-task staff release, bulk QRs, credential sharing, analytics, and strict Room-JWT isolation.',
    cases: [
      {
        id: 'TC-19',
        title: 'Smart Staff Auto-Assignment & Multi-Task Release',
        app: 'AURA Staff + Admin',
        steps: 'Assign 2 tasks to Priya Nair (staying Busy). Resolve 1st task -> check Admin -> resolve 2nd task -> check Admin.',
        expected: 'Priya stays Busy while 1 task remains open, and automatically flips back to Free only when 0 active tasks remain.',
      },
      {
        id: 'TC-20',
        title: 'Bulk Printable Room QRs & Staff Credential Modal',
        app: 'AURA Admin',
        steps: 'In Admin -> Rooms, click Print All QRs. In Admin -> Staff, add a staff member.',
        expected: 'Printable sheet of all Room QRs opens; new staff gets an auto-provisioned login and Copy-for-WhatsApp modal.',
      },
      {
        id: 'TC-21',
        title: 'Zero-Trust Room-JWT Isolation & Emergency Escalation',
        app: 'Guest PWA + Backend',
        steps: 'Say "I need a doctor, medical emergency" or attempt to ask about another room\'s orders.',
        expected: 'Emergency creates a critical priority ticket immediately; cross-room data access is blocked by Room-JWT enforcement.',
      },
      {
        id: 'TC-22',
        title: 'Light / Dark Modes & Standalone Docs Access',
        app: 'All 4 Apps',
        steps: 'Toggle Dark/Light mode on Guest, Admin, Staff, and KDS. Open About AURA & Testing Docs from Admin Login without signing in.',
        expected: 'All apps switch themes cleanly; About AURA and Testing Docs are readable both before and after Admin sign-in.',
      },
    ],
  },
  {
    id: 'creds',
    title: 'Live URLs & Credentials',
    subtitle: 'Direct links and test credentials for all four AURA applications.',
    isCreds: true,
    cases: [],
  },
]

export default function TestingDocs({ standalone = false, darkMode = false, setDarkMode }) {
  const [activeId, setActiveId] = useState('guest')
  const activeSuite = SUITES.find(x => x.id === activeId) || SUITES[0]

  return (
    <div className={standalone ? s.standaloneWrap : s.wrap}>
      <header className={s.topbar}>
        <div className={s.brand}>
          <svg width="34" height="34" viewBox="0 0 36 36" fill="none" style={{ flexShrink: 0 }}>
            <defs>
              <linearGradient id="auraTestGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6D28D9" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="10" fill="url(#auraTestGrad)" />
            <path d="M11 26L18 10L25 26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.5 21H22.5" stroke="#EDE9FE" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="7.2" r="1.6" fill="#FDE68A" />
          </svg>
          <div>
            <div className={s.brandTitle}>AURA Testing Docs</div>
            <div className={s.brandSub}>End-to-End Verification Suite</div>
          </div>
        </div>

        <div className={s.topActions}>
          <Link to="/about" className={s.btnGhost}>About AURA</Link>
          {setDarkMode && (
            <button type="button" className={s.btnGhost} onClick={() => setDarkMode(d => !d)}>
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
        {/* Two Ways to Test Banner */}
        <section className={s.quickBanner}>
          <div className={s.bannerHead}>
            <h1 className={s.bannerTitle}>Two Ways to Test AURA End-to-End</h1>
            <span className={`${s.chip} ${s.chipGreen}`}>22 Test Cases Across 4 Apps</span>
          </div>
          <div className={s.waysGrid}>
            <div className={s.wayCard}>
              <div className={s.wayHead}>
                <span className={s.wayTitle}>Option 1 · Laptop Demo Room (Zero Setup)</span>
                <span className={`${s.chip} ${s.chipGreen}`}>Fastest</span>
              </div>
              <p className={s.wayDesc}>
                Open the <strong>Guest App URL</strong> in your laptop or mobile browser and click{' '}
                <strong>&ldquo;Launch Judge Demo (Room 304)&rdquo;</strong>. It starts a fresh, stateless voice session immediately.
              </p>
            </div>
            <div className={s.wayCard}>
              <div className={s.wayHead}>
                <span className={s.wayTitle}>Option 2 · Real Room QR Scan Flow</span>
                <span className={s.chip}>Full Hotel Flow</span>
              </div>
              <p className={s.wayDesc}>
                Sign in to <strong>AURA Admin</strong> (<code>admin@demo-hotel.com</code> / <code>aura@2024</code>), open{' '}
                <strong>Rooms</strong>, view or print any Room&apos;s <strong>QR code</strong>, and scan it on your phone.
              </p>
            </div>
          </div>
        </section>

        {/* Left Tab Nav + Test Cases Panel */}
        <div className={s.layout}>
          <aside className={s.sideNav}>
            <div className={s.sideLabel}>Test Suites</div>
            {SUITES.map(suite => (
              <button
                key={suite.id}
                type="button"
                onClick={() => setActiveId(suite.id)}
                className={`${s.sideBtn} ${activeId === suite.id ? s.sideBtnActive : ''}`}
              >
                <span>{suite.title}</span>
                {suite.cases.length > 0 && <span className={s.countPill}>{suite.cases.length}</span>}
              </button>
            ))}
          </aside>

          <section className={s.content}>
            <div className={s.suiteHead}>
              <h2 className={s.suiteTitle}>{activeSuite.title}</h2>
              <p className={s.suiteSub}>{activeSuite.subtitle}</p>
            </div>

            {activeSuite.isCreds ? (
              <div className={s.credGrid}>
                <div className={s.credBox}>
                  <strong>AURA Guest App</strong>
                  <a className={s.credUrl} href="https://aura-v2-guest-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">
                    aura-v2-guest-633286673637.asia-south1.run.app
                  </a>
                  <p className={s.tcText}>No login required. Click &ldquo;Launch Judge Demo (Room 304)&rdquo; or scan any Room QR.</p>
                </div>
                <div className={s.credBox}>
                  <strong>AURA Admin</strong>
                  <a className={s.credUrl} href="https://aura-v2-admin-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">
                    aura-v2-admin-633286673637.asia-south1.run.app
                  </a>
                  <p className={s.tcText}>Email: <code>admin@demo-hotel.com</code><br />Password: <code>aura@2024</code></p>
                </div>
                <div className={s.credBox}>
                  <strong>AURA Staff</strong>
                  <a className={s.credUrl} href="https://aura-v2-staff-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">
                    aura-v2-staff-633286673637.asia-south1.run.app
                  </a>
                  <p className={s.tcText}>
                    Priya Nair: <code>9999999999</code> / <code>Aura@2024</code><br />
                    Ravi Verma: <code>9876543210</code> / <code>Aura@2024</code><br />
                    Amit Kumar: <code>9876543212</code> / <code>Aura@2024</code>
                  </p>
                </div>
                <div className={s.credBox}>
                  <strong>AURA Kitchen (KDS)</strong>
                  <a className={s.credUrl} href="https://aura-v2-kds-633286673637.asia-south1.run.app" target="_blank" rel="noreferrer">
                    aura-v2-kds-633286673637.asia-south1.run.app
                  </a>
                  <p className={s.tcText}>No login required (auto-authenticates).</p>
                </div>
              </div>
            ) : (
              <div className={s.tcList}>
                {activeSuite.cases.map(tc => (
                  <div key={tc.id} className={s.tcCard}>
                    <div className={s.tcTop}>
                      <div>
                        <span className={s.tcId}>{tc.id}</span>
                        <span className={s.tcTitle}>{tc.title}</span>
                      </div>
                      <span className={s.chip}>{tc.app}</span>
                    </div>
                    <div className={s.tcBody}>
                      <div className={s.tcCol}>
                        <div className={s.tcColLabel}>How to Test</div>
                        <p className={s.tcText}>{tc.steps}</p>
                      </div>
                      <div className={s.tcCol}>
                        <div className={s.tcColLabel}>Expected Result</div>
                        <p className={s.tcText}>{tc.expected}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
