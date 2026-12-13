import React, { useState, useEffect, useLayoutEffect } from 'react'
import { Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from './lib/firebase'
import { doc, getDoc, collection, onSnapshot } from 'firebase/firestore'
import { db } from './lib/firebase'
import Login         from './pages/Login'
import GuestRequests from './pages/GuestRequests'
import Settings      from './pages/Settings'
import Menu          from './pages/Menu'
import Analytics     from './pages/Analytics'
import Rooms         from './pages/Rooms'
import Services      from './pages/Services'
import Staff         from './pages/Staff'
import HotelProfile  from './pages/HotelProfile'
import About         from './pages/About'
import TestingDocs   from './pages/TestingDocs'
import AuraCommand   from './components/AuraCommand'
import s from './App.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

const NAV_PRIMARY = [
  { to: '/guest-requests', label: 'Guest Requests', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/></svg> },
  { to: '/menu',      label: 'Menu',       icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></svg> },
  { to: '/rooms',     label: 'Rooms',      icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/><path d="M6 8v-2a2 2 0 012-2h8a2 2 0 012 2v2"/></svg> },
  { to: '/services',  label: 'Services',   icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg> },
  { to: '/staff',     label: 'Staff',      icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg> },
]

const NAV_SECONDARY = [
  { to: '/analytics', label: 'Analytics', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg> },
  { to: '/settings',  label: 'Settings',  icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/></svg> },
]

export default function App() {
  const location = useLocation()
  const [user, setUser]           = useState(undefined)   // undefined = loading
  const [hotelName, setHotelName] = useState('Hotel')
  const [darkMode, setDarkMode]   = useState(() => localStorage.getItem('aura-theme') === 'dark')
  const [onShift, setOnShift]     = useState([])   // staff on duty today
  const [cmdOpen, setCmdOpen]     = useState(false) // AURA Command panel

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    localStorage.setItem('aura-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  // Auth listener
  useEffect(() => {
    return onAuthStateChanged(auth, u => setUser(u || null))
  }, [])

  // Load hotel name for sidebar profile
  useEffect(() => {
    if (!user) return
    getDoc(doc(db, 'hotels', HOTEL_ID)).then(d => {
      if (d.exists()) setHotelName(d.data().hotel_name || 'Your Hotel')
    }).catch(() => {})
  }, [user])

  // Live staff-on-shift listener — anyone with shift_active: true
  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'staff'),
      (snap) => {
        const all = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        // Show shift_active or on-duty staff first, then fall back to all staff if none flagged
        const active = all.filter(s => s.shift_active || s.status === 'on-duty')
        setOnShift(active.length > 0 ? active : all.slice(0, 6))
      },
      () => {}
    )
    return unsub
  }, [user])

  // Loading
  if (user === undefined) {
    return (
      <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'var(--bg)' }}>
        <div style={{ width:40, height:40, borderRadius:'50%', border:'3px solid var(--primary)', borderTopColor:'transparent', animation:'spin .8s linear infinite' }} />
      </div>
    )
  }

  // Standalone /about and /testing routes (always full-screen, clean outside Admin shell)
  if (location.pathname === '/about') {
    return <About standalone darkMode={darkMode} setDarkMode={setDarkMode} />
  }
  if (location.pathname === '/testing') {
    return <TestingDocs standalone darkMode={darkMode} setDarkMode={setDarkMode} />
  }

  // Not logged in → Login page
  if (!user) return <Login />

  const hotelInitial = hotelName.charAt(0).toUpperCase()

  return (
    <div className={s.shell}>
      {/* ── Sidebar ── */}
      <aside className={s.sidebar}>
        {/* Logo */}
        <div className={s.sidebarLogo}>
          <svg width="34" height="34" viewBox="0 0 36 36" fill="none" style={{ flexShrink: 0, borderRadius: 10, boxShadow: '0 2px 10px rgba(124,58,237,0.25)' }}>
            <defs>
              <linearGradient id="auraGradAdmin" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6D28D9" />
                <stop offset="55%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="10" fill="url(#auraGradAdmin)" />
            <path d="M11 26L18 10L25 26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.5 21H22.5" stroke="#EDE9FE" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="7.2" r="1.6" fill="#FDE68A" />
          </svg>
          <div style={{ flex:1 }}>
            <div className={s.logoName} style={{ color: darkMode ? '#F8FAFC' : '#000000' }}>AURA Admin</div>
            <div className={s.logoSub}>Hotel Console</div>
          </div>
          <button onClick={() => setDarkMode(d => !d)}
            style={{ background:'transparent', border:'none', cursor:'pointer', fontSize:16, padding:4, color:'var(--dim)' }}
            title="Toggle theme">{darkMode ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg> : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>}</button>
        </div>

        {/* Primary nav */}
        <nav className={s.nav}>
          {NAV_PRIMARY.map(n => (
            <NavLink key={n.to} to={n.to}
              className={({ isActive }) => `${s.navItem} ${isActive ? s.navActive : ''}`}>
              <span className={s.navIcon}>{n.icon}</span>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Divider */}
        <div style={{ height:1, background:'var(--border)', margin:'6px 12px' }} />

        {/* Secondary nav */}
        <nav className={s.nav} style={{ flex:'none' }}>
          {NAV_SECONDARY.map(n => {
            const isDoc = n.to === '/about' || n.to === '/testing'
            return (
              <NavLink
                key={n.to}
                to={n.to}
                {...(isDoc ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className={({ isActive }) => `${s.navItem} ${isActive ? s.navActive : ''}`}>
                <span className={s.navIcon}>{n.icon}</span>
                <span>{n.label}</span>
              </NavLink>
            )
          })}
        </nav>

        {/* Footer — hotel profile + sign out */}
        <div className={s.sidebarFooter}>
          <NavLink to="/hotel-profile"
            className={({ isActive }) => `${s.profileLink} ${isActive ? s.navActive : ''}`}>
            <div className={s.hotelAvatar}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="9" y1="6" x2="10" y2="6"/><line x1="14" y1="6" x2="15" y2="6"/><line x1="9" y1="10" x2="10" y2="10"/><line x1="14" y1="10" x2="15" y2="10"/><line x1="9" y1="14" x2="10" y2="14"/><line x1="14" y1="14" x2="15" y2="14"/><path d="M10 22v-4h4v4"/></svg></div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--text)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{hotelName}</div>
              <div style={{ fontSize:10, color:'var(--dim)' }}>Hotel Profile</div>
            </div>
          </NavLink>
          <button onClick={() => signOut(auth)}
            style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'center', gap:6, background:'transparent', border:'1px solid var(--border)', borderRadius:8, padding:'7px 12px', fontSize:11, fontWeight:600, color:'var(--dim)', cursor:'pointer', marginTop:6, textAlign:'center' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Sign Out
          </button>
          <div style={{ fontSize:10, color:'var(--dim)', textAlign:'center', marginTop:8, opacity:.5 }}>
            AURA v1.0 · Powered by Gemini
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <main className={s.main}>
        <Routes>
          <Route path="/"              element={<Navigate to="/guest-requests" replace />} />
          <Route path="/guest-requests" element={<GuestRequests />} />
          <Route path="/dashboard"     element={<Navigate to="/guest-requests" replace />} />
          <Route path="/tickets"       element={<Navigate to="/guest-requests" replace />} />
          <Route path="/menu"          element={<Menu />} />
          <Route path="/rooms"         element={<Rooms />} />
          <Route path="/services"      element={<Services />} />
          <Route path="/staff"         element={<Staff />} />
          <Route path="/analytics"     element={<Analytics />} />
          <Route path="/settings"      element={<Settings />} />
          <Route path="/hotel-profile" element={<HotelProfile />} />
          <Route path="/about"         element={<About darkMode={darkMode} setDarkMode={setDarkMode} />} />
          <Route path="/testing"       element={<TestingDocs darkMode={darkMode} setDarkMode={setDarkMode} />} />
        </Routes>
      </main>

      {/* ── Right panel: Staff on Shift ── */}
      <aside className={s.rightPanel}>
        <div className={s.rpHeader}>
          <span className={s.shiftDot} />
          <span className={s.rpTitle}>On Shift Today</span>
          <span className={s.shiftCount}>{onShift.length}</span>
        </div>

        <div className={s.shiftList}>
          {onShift.length === 0 ? (
            <div className={s.shiftEmpty}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{opacity:.3}}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
              <div>No staff on shift yet</div>
            </div>
          ) : onShift.map(member => {
            const initials = (member.name || member.email || '?')
              .split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
            const dept = (member.department || member.type || '').toLowerCase()
            const DEPT_COLOR = {
              housekeeping: '#059669', 'f&b': '#D97706', maintenance: '#2563EB',
              concierge: '#7C3AED', security: '#DC2626', management: '#6B7280',
            }
            const color = DEPT_COLOR[dept] || '#7C3AED'
            const isBusy = member.status === 'busy'
            return (
              <div key={member.id} className={s.shiftCard}>
                <div className={s.shiftAvatar} style={{ background: color + '20', color }}>
                  {initials}
                  <span className={`${s.shiftOnline} ${isBusy ? s.shiftBusy : ''}`} />
                </div>
                <div className={s.shiftInfo}>
                  <div className={s.shiftName}>{member.name || member.email?.split('@')[0] || 'Staff'}</div>
                  <div className={s.shiftDept} style={{ color }}>{dept || 'General'}</div>
                </div>
                <div
                  className={s.shiftPill}
                  style={
                    isBusy
                      ? { background: 'rgba(245, 158, 11, 0.14)', color: '#D97706' }
                      : { background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }
                  }
                >
                  {isBusy ? 'Busy' : 'Free'}
                </div>
              </div>
            )
          })}
        </div>

        {/* Divider */}
        <div className={s.rpDivider} />

        {/* Quick dept summary */}
        <div className={s.rpSummary}>
          {['housekeeping','f&b','maintenance','concierge'].map(dept => {
            const count = onShift.filter(m => (m.department||m.type||'').toLowerCase() === dept).length
            if (!count) return null
            const labels = { housekeeping:'Housekeeping', 'f&b':'F&B', maintenance:'Maintenance', concierge:'Concierge' }
            const colors = { housekeeping:'#059669', 'f&b':'#D97706', maintenance:'#2563EB', concierge:'#7C3AED' }
            return (
              <div key={dept} className={s.rpDeptRow}>
                <span className={s.rpDeptDot} style={{ background: colors[dept] }} />
                <span className={s.rpDeptName}>{labels[dept]}</span>
                <span className={s.rpDeptCount}>{count}</span>
              </div>
            )
          })}
        </div>
      </aside>

      {/* ── AURA Command floating FAB ───────────────────────────────────────── */}
      <button
        onClick={() => setCmdOpen(o => !o)}
        title="AURA Command — AI Operations Assistant"
        style={{
          position: 'fixed', bottom: 28, right: 28, zIndex: 1100,
          width: 52, height: 52, borderRadius: '50%',
          background: cmdOpen
            ? 'linear-gradient(135deg, #4C1D95, #6D28D9)'
            : 'linear-gradient(135deg, #6D28D9, #7C3AED)',
          border: 'none', cursor: 'pointer',
          boxShadow: cmdOpen
            ? '0 4px 24px rgba(124,58,237,0.7)'
            : '0 4px 20px rgba(124,58,237,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', transition: 'all .2s', transform: cmdOpen ? 'scale(1.08)' : 'scale(1)',
        }}
      >
        {cmdOpen
          ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          : <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M12 2C12 2 13.5 8 18 9C13.5 10 12 16 12 16C12 16 10.5 10 6 9C10.5 8 12 2 12 2Z" fill="white" opacity="0.95"/>
              <path d="M19 2C19 2 19.8 5 22 5.5C19.8 6 19 9 19 9C19 9 18.2 6 16 5.5C18.2 5 19 2 19 2Z" fill="white" opacity="0.6"/>
            </svg>
        }
      </button>

      {/* ── AURA Command panel (slide-in) ──────────────────────────────────── */}
      {cmdOpen && (
        <div style={{
          position: 'fixed', bottom: 92, right: 28, zIndex: 1099,
          width: 380, height: 580, borderRadius: 16,
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
          overflow: 'hidden', animation: 'cmdSlideIn .2s ease',
        }}>
          <AuraCommand hotelId={HOTEL_ID} />
        </div>
      )}

    </div>
  )
}
