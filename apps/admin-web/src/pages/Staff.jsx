import React, { useState, useEffect } from 'react'
import { collection, deleteDoc, doc, onSnapshot } from 'firebase/firestore'
import { getAuth } from 'firebase/auth'
import { db } from '../lib/firebase'
import ImportModal from '../components/ImportModal'
import s from './Staff.module.css'

const HOTEL_ID    = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const BACKEND_URL = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'

const DEPARTMENTS = ['housekeeping', 'maintenance', 'F&B', 'front_desk', 'kitchen']
const DEPT_LABELS = {
  housekeeping: 'Housekeeping',
  maintenance:  'Maintenance',
  'F&B':        'F&B',
  front_desk:   'Front Desk',
  kitchen:      'Kitchen',
}
const ROLES = ['staff', 'supervisor', 'manager']

const EMPTY_FORM = { name: '', mobile: '', department: 'housekeeping', role: 'staff' }

/** Get the logged-in admin's Firebase ID token for backend API calls */
async function getAdminToken() {
  const user = getAuth().currentUser
  if (!user) throw new Error('Not logged in')
  return user.getIdToken()
}

function DeptBadge({ dept }) {
  const colors = {
    housekeeping: { bg: 'rgba(124,58,237,.12)',  color: 'var(--primary)',  border: 'rgba(124,58,237,.3)' },
    maintenance:  { bg: 'rgba(138,160,208,.12)', color: '#8AA0D0',      border: 'rgba(138,160,208,.3)' },
    'F&B':        { bg: 'rgba(201,149,108,.12)', color: 'var(--gold)',  border: 'rgba(201,149,108,.3)' },
    front_desk:   { bg: 'rgba(100,180,100,.12)', color: '#64B464',      border: 'rgba(100,180,100,.3)' },
    kitchen:      { bg: 'rgba(220,80,60,.1)',    color: '#E06070',      border: 'rgba(220,80,60,.25)' },
  }
  const c = colors[dept] || { bg: 'var(--bg3)', color: 'var(--dim)', border: 'var(--border)' }
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 8,
      background: c.bg, color: c.color, border: `1px solid ${c.border}`,
      textTransform: 'capitalize',
    }}>
      {DEPT_LABELS[dept] || dept}
    </span>
  )
}

function RoleBadge({ role }) {
  const cls = role === 'manager' ? s.roleManager : role === 'supervisor' ? s.roleSupervisor : s.roleStaff
  return <span className={`${s.roleBadge} ${cls}`}>{role}</span>
}

/** Credentials modal — shows what admin sends to staff via WhatsApp */
function CredsModal({ member, onClose }) {
  const [copied, setCopied] = useState(false)

  const staffAppUrl = import.meta.env.VITE_STAFF_APP_URL || 'https://aura-staff-web-633286673637.asia-south1.run.app'
  const shareText =
    `AURA Staff Login\n` +
    `Hotel: ${HOTEL_ID}\n` +
    `Mobile: ${member.mobile}\n` +
    `Password: ${member.auth_password}\n` +
    `App: ${staffAppUrl}`

  const copyToClipboard = () => {
    navigator.clipboard?.writeText(shareText).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className={s.overlay} onClick={onClose}>
      <div className={s.credsModal} onClick={e => e.stopPropagation()}>
        <div className={s.credsHeader}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg> Login Credentials</span>
          <button className={s.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div className={s.credsName}>{member.name}</div>
        <div className={s.crewHint}>Share these credentials with the staff member via WhatsApp or in person.</div>

        <div className={s.credsField}>
          <span className={s.credsLabel}>Mobile Number</span>
          <span className={s.credsValue}>{member.mobile}</span>
        </div>
        <div className={s.credsField}>
          <span className={s.credsLabel}>Password</span>
          <span className={s.credsValue} style={{ fontFamily: 'monospace', letterSpacing: '0.08em' }}>
            {member.auth_password}
          </span>
        </div>
        <div className={s.credsField}>
          <span className={s.credsLabel}>Firebase Auth Email (internal)</span>
          <span className={s.credsValue} style={{ fontSize: 10, color: 'var(--muted)' }}>
            {member.auth_email}
          </span>
        </div>

        <div className={s.credsNote}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span> Account is active immediately — staff can sign in right away on the Staff App with Mobile + Password.
        </div>

        <button className={s.copyBtn} onClick={copyToClipboard}>
          {copied ? 'Copied!' : <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 4, verticalAlign: 'middle' }}><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>Copy for WhatsApp</>}
        </button>
      </div>
    </div>
  )
}

export default function Staff() {
  const [staff, setStaff]         = useState([])
  const [form, setForm]           = useState(EMPTY_FORM)
  const [saving, setSaving]       = useState(false)
  const [removing, setRemoving]   = useState(null)
  const [msg, setMsg]             = useState('')
  const [viewCreds, setViewCreds] = useState(null)   // staff member whose creds to show
  const [showImport, setShowImport] = useState(false)

  useEffect(() => {
    return onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'staff'),
      snap => setStaff(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  async function handleAdd() {
    const name   = form.name.trim()
    const mobile = form.mobile.trim()
    if (!name || !mobile) { setMsg('Name and mobile number are required.'); return }
    if (!/^\d{7,15}$/.test(mobile)) { setMsg('Enter a valid mobile number (digits only, 7–15 digits).'); return }

    setSaving(true)
    setMsg('')
    try {
      const token = await getAdminToken()
      const res   = await fetch(`${BACKEND_URL}/api/admin/staff`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          hotel_id:   HOTEL_ID,
          name,
          mobile,
          department: form.department,
          role:       form.role,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `HTTP ${res.status}`)
      }
      // res includes credentials — open the modal immediately so admin can share
      const creds = await res.json()
      setForm(EMPTY_FORM)
      setMsg(`${name} added. Firebase Auth account created automatically.`)
      // Show credentials straight away (staff member just got provisioned)
      setViewCreds(creds)
    } catch (e) {
      setMsg('Error: ' + e.message)
    }
    setSaving(false)
  }

  async function handleRemove(id) {
    setRemoving(id)
    try {
      const token = await getAdminToken()
      const res   = await fetch(`${BACKEND_URL}/api/admin/staff/${id}`, {
        method:  'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hotel_id: HOTEL_ID }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `HTTP ${res.status}`)
      }
    } catch (e) {
      setMsg('Error: ' + e.message)
    }
    setRemoving(null)
  }

  const onDuty  = staff.filter(m => m.status === 'on-duty').length
  const offDuty = staff.filter(m => m.status !== 'on-duty').length

  return (
    <div className={s.page}>
      {viewCreds && <CredsModal member={viewCreds} onClose={() => setViewCreds(null)} />}

      <div className={s.pageHeader}>
        <h1>Staff</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className={s.stats}>
            <span className={s.statPill + ' ' + s.pillOn}>{onDuty} On Duty</span>
            <span className={s.statPill + ' ' + s.pillOff}>{offDuty} Off Duty</span>
          </div>
          <button onClick={() => setShowImport(true)} style={{ background: 'linear-gradient(135deg,#6D28D9,#7C3AED)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            ✦ AI Import
          </button>
        </div>
      </div>
      {showImport && <ImportModal target="staff" onClose={() => setShowImport(false)} onCommit={() => setShowImport(false)} />}

      <div className={s.layout}>
        {/* Staff list */}
        <div className={s.card}>
          <div className={s.cardHeader}>
            <h2>Staff Members</h2>
            <span className={s.count}>{staff.length} total</span>
          </div>

          {msg && <div className={s.msgBanner}>{msg}</div>}

          <div className={s.staffList}>
            {staff.length === 0 && (
              <div className={s.empty}>No staff members yet. Add one using the form →</div>
            )}
            {staff.map(m => (
              <div key={m.id} className={s.staffRow}>
                <div className={s.avatar}>{(m.name || '?')[0].toUpperCase()}</div>
                <div className={s.staffInfo}>
                  <div className={s.staffName}>{m.name}</div>
                  <div className={s.staffEmail}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 3, verticalAlign: 'middle' }}><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>{m.mobile || m.email || '—'}</div>
                </div>
                <div className={s.staffBadges}>
                  <DeptBadge dept={m.department} />
                  <RoleBadge role={m.role} />
                </div>
                <span className={`${s.statusDot} ${m.status === 'on-duty' ? s.dotOn : s.dotOff}`}
                  title={m.status || 'off-duty'} />
                <button
                  className={s.credsBtn}
                  onClick={() => setViewCreds({ ...m, auth_password: m.auth_password || '—' })}
                  title="View login credentials"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 3, verticalAlign: 'middle' }}><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>Creds
                </button>
                <button
                  className={s.removeBtn}
                  onClick={() => handleRemove(m.id)}
                  disabled={removing === m.id}
                  title="Remove staff member"
                >
                  {removing === m.id ? '…' : '✕'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Add Staff form */}
        <div className={s.card}>
          <div className={s.cardHeader}>
            <h2>Add Staff</h2>
          </div>
          <div className={s.authNote}>
            Login credentials and Firebase Auth accounts are created automatically
            when you add a staff member. Use <strong>Creds</strong> anytime to view &amp; share them.
          </div>

          <div className={s.formStack}>
            <div className={s.formField}>
              <label className={s.label}>Full Name</label>
              <input
                className={s.input}
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Ravi Kumar"
              />
            </div>
            <div className={s.formField}>
              <label className={s.label}>Mobile Number</label>
              <input
                type="tel"
                className={s.input}
                value={form.mobile}
                onChange={e => setForm(f => ({ ...f, mobile: e.target.value.replace(/\D/g, '') }))}
                placeholder="e.g. 9876543210"
                maxLength={15}
              />
            </div>
            <div className={s.formRow}>
              <div className={s.formField}>
                <label className={s.label}>Department</label>
                <select
                  className={s.select}
                  value={form.department}
                  onChange={e => setForm(f => ({ ...f, department: e.target.value }))}
                >
                  {DEPARTMENTS.map(d => (
                    <option key={d} value={d}>{DEPT_LABELS[d]}</option>
                  ))}
                </select>
              </div>
              <div className={s.formField}>
                <label className={s.label}>Role</label>
                <select
                  className={s.select}
                  value={form.role}
                  onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                >
                  {ROLES.map(r => (
                    <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
                  ))}
                </select>
              </div>
            </div>

            <button className={s.btnPrimary} onClick={handleAdd} disabled={saving}>
              {saving ? 'Adding...' : '+ Add Staff Member'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
