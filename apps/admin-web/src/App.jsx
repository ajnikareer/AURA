import React, { useState } from 'react'
import { Routes, Route, NavLink, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Settings  from './pages/Settings'
import Tickets   from './pages/Tickets'
import Menu      from './pages/Menu'
import AuraCommand from './components/AuraCommand'
import s from './App.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

const NAV = [
  { to: '/dashboard', label: 'Dashboard',   icon: '⬛' },
  { to: '/tickets',   label: 'Tickets',      icon: '🎫' },
  { to: '/menu',      label: 'Menu',         icon: '🍽' },
  { to: '/settings',  label: 'Settings',     icon: '⚙' },
]

export default function App() {
  const [commandOpen, setCommandOpen] = useState(true)

  return (
    <div className={s.shell}>
      {/* ── Sidebar ── */}
      <aside className={s.sidebar}>
        <div className={s.sidebarLogo}>
          <div className={s.logoMark}>A</div>
          <div>
            <div className={s.logoName}>AURA</div>
            <div className={s.logoSub}>Admin Console</div>
          </div>
        </div>

        <nav className={s.nav}>
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to}
              className={({ isActive }) => `${s.navItem} ${isActive ? s.navActive : ''}`}>
              <span className={s.navIcon}>{n.icon}</span>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={s.sidebarFooter}>
          <button
            className={`${s.commandToggle} ${commandOpen ? s.commandOpen : ''}`}
            onClick={() => setCommandOpen(o => !o)}>
            <span>⚡</span>
            <span>AURA Command</span>
            <span className={s.toggleArrow}>{commandOpen ? '◀' : '▶'}</span>
          </button>
        </div>
      </aside>

      {/* ── Main content ── */}
      <main className={s.main}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/settings"  element={<Settings />} />
          <Route path="/tickets"   element={<Tickets />} />
          <Route path="/menu"      element={<Menu />} />
        </Routes>
      </main>

      {/* ── AURA Command panel ── */}
      {commandOpen && (
        <div className={s.commandPanel}>
          <AuraCommand hotelId={HOTEL_ID} />
        </div>
      )}
    </div>
  )
}
