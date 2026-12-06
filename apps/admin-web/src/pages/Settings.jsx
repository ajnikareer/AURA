/**
 * Settings page — POS / KDS integration.
 * Hotel branding has moved to Hotel Profile.
 * Services configuration has moved to Services.
 */
import React, { useState, useEffect } from 'react'
import { doc, updateDoc, getDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import s from './Settings.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const BACKEND  = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_BACKEND_URL || ''

// ─── POS Integration ──────────────────────────────────────────────────────────
const POS_PROVIDERS = [
  { value: 'mock',      label: 'Mock (Demo / No POS)', desc: 'Simulates Petpooja & Square payloads. Use for hackathon demo.' },
  { value: 'petpooja',  label: 'Petpooja',              desc: '1L+ restaurants in India. Contact support@petpooja.com for sandbox.' },
  { value: 'square',    label: 'Square',                 desc: 'Open sandbox at developer.squareup.com. Instant credentials.' },
  { value: 'simphony',  label: 'Oracle Micros Simphony', desc: '5-star hotel standard. Requires OHIP partner program.' },
  { value: 'posist',    label: 'Posist (Restroworks)',   desc: 'QSR chains in India. Contact developer.posist.com.' },
]

const POS_FIELDS = {
  mock:     [],
  petpooja: [
    { key: 'app_key',      label: 'App Key',      type: 'text' },
    { key: 'app_secret',   label: 'App Secret',   type: 'password' },
    { key: 'access_token', label: 'Access Token', type: 'password' },
    { key: 'rest_id',      label: 'Restaurant ID', type: 'text' },
  ],
  square: [
    { key: 'access_token', label: 'Access Token',  type: 'password' },
    { key: 'location_id',  label: 'Location ID',   type: 'text' },
    { key: 'environment',  label: 'Environment',   type: 'select', options: ['sandbox','production'] },
  ],
  simphony: [
    { key: 'base_url',          label: 'Base URL',          type: 'text' },
    { key: 'client_id',         label: 'Client ID',         type: 'text' },
    { key: 'client_secret',     label: 'Client Secret',     type: 'password' },
    { key: 'property_code',     label: 'Property Code',     type: 'text' },
    { key: 'revenue_center_id', label: 'Revenue Center ID', type: 'text' },
  ],
  posist: [
    { key: 'api_key',       label: 'API Key',       type: 'password' },
    { key: 'restaurant_id', label: 'Restaurant ID', type: 'text' },
    { key: 'base_url',      label: 'Base URL',       type: 'text' },
  ],
}

function POSIntegration({ hotelId }) {
  const [provider, setProvider] = useState('mock')
  const [creds, setCreds]       = useState({})
  const [testStatus, setTest]   = useState(null)
  const [saving, setSaving]     = useState(false)
  const [saved, setSaved]       = useState(false)

  useEffect(() => {
    getDoc(doc(db, 'hotels', hotelId)).then(snap => {
      if (snap.exists()) {
        const posConfig = snap.data().pos_config || {}
        setProvider(posConfig.provider || 'mock')
        setCreds(posConfig)
      }
    })
  }, [hotelId])

  const setField = (key, val) => setCreds(c => ({ ...c, [key]: val }))
  const selectedProvider = POS_PROVIDERS.find(p => p.value === provider)
  const fields = POS_FIELDS[provider] || []

  const testConnection = async () => {
    setTest('testing')
    try {
      if (provider === 'mock') {
        await new Promise(r => setTimeout(r, 600))
        setTest('ok')
      } else {
        const resp = await fetch(`${BACKEND}/api/kds/test-connection`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider, hotel_id: hotelId, config: creds }),
        })
        if (!resp.ok) throw new Error('Request failed')
        const data = await resp.json()
        setTest((data.ok || data.success) ? 'ok' : 'fail')
      }
    } catch { setTest('fail') }
    setTimeout(() => setTest(null), 4000)
  }

  const savePOS = async () => {
    setSaving(true)
    try {
      await updateDoc(doc(db, 'hotels', hotelId), { pos_config: { provider, ...creds } })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      console.error('Failed to save POS config:', err)
    } finally {
      setSaving(false)
    }
  }

  const testColor = { ok: '#10B981', fail: '#EF4444', testing: '#F59E0B' }[testStatus]
  const testLabel = { ok: '✓ Connected', fail: '✗ Failed', testing: 'Testing…' }[testStatus]

  return (
    <div className={s.card} style={{ gridColumn: '1 / -1' }}>
      <h2 className={s.cardTitle}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{display:'inline',verticalAlign:'middle',marginRight:6}}><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>POS / KDS Integration</h2>
      <p className={s.cardSub}>Connect your restaurant POS. Guest AI orders → POS → KDS in real time. Bi-directional 86/OOS updates.</p>

      <label className={s.label}>POS Provider</label>
      <div className={s.posProviderGrid}>
        {POS_PROVIDERS.map(p => (
          <div key={p.value}
               className={`${s.posCard} ${provider === p.value ? s.posCardSel : ''}`}
               onClick={() => { setProvider(p.value); setCreds({}) }}>
            <div className={s.posCardLabel}>{p.label}</div>
            <div className={s.posCardDesc}>{p.desc}</div>
          </div>
        ))}
      </div>

      {fields.length > 0 && (
        <div className={s.posFields}>
          <div className={s.posFieldsTitle}>Credentials — {selectedProvider?.label}</div>
          <div className={s.posFieldGrid}>
            {fields.map(f => (
              <div key={f.key} className={s.posField}>
                <label className={s.label}>{f.label}</label>
                {f.type === 'select' ? (
                  <select className={s.input} value={creds[f.key] || f.options[0]} onChange={e => setField(f.key, e.target.value)}>
                    {f.options.map(o => <option key={o}>{o}</option>)}
                  </select>
                ) : (
                  <input className={s.input} type={f.type} value={creds[f.key] || ''}
                         onChange={e => setField(f.key, e.target.value)}
                         placeholder={`Enter ${f.label}`} autoComplete="off" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {provider === 'mock' && (
        <div className={s.mockNotice}>
          <span className={s.mockBadge}>DEMO MODE</span>
          Mock POS generates realistic Petpooja &amp; Square payloads locally. The Raw Payload Inspector on the KDS screen will show both formats. No real POS credentials needed.
        </div>
      )}

      <div className={s.posActions}>
        <button className={s.testBtn} onClick={testConnection} disabled={testStatus === 'testing'}>
          {testStatus === 'testing' ? 'Testing…' : 'Test Connection'}
        </button>
        {testStatus && <span className={s.testResult} style={{ color: testColor }}>{testLabel}</span>}
        <button className={s.saveBtn} onClick={savePOS} disabled={saving} style={{ marginLeft: 'auto' }}>
          {saved ? '✓ Saved!' : saving ? 'Saving…' : 'Save POS Config'}
        </button>
      </div>
    </div>
  )
}

// ─── Main Settings page ───────────────────────────────────────────────────────
export default function Settings() {
  return (
    <div className={s.page}>
      <div className={s.pageHeader}>
        <h1>Settings</h1>
        <div className={s.headerSub}>POS and integration configuration</div>
      </div>

      {/* Moved sections notice */}
      <div className={s.movedNotice}>
        <div className={s.movedNoticeRow}>
          <span className={s.movedIcon}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="9" y1="6" x2="10" y2="6"/><line x1="14" y1="6" x2="15" y2="6"/><line x1="9" y1="10" x2="10" y2="10"/><line x1="14" y1="10" x2="15" y2="10"/><path d="M10 22v-4h4v4"/></svg></span>
          <div>
            <div className={s.movedTitle}>Hotel branding has moved</div>
            <div className={s.movedSub}>Hotel name, logo, colors, tagline, and AI persona are now in <strong>Hotel Profile</strong>.</div>
          </div>
        </div>
        <div className={s.movedNoticeRow}>
          <span className={s.movedIcon}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg></span>
          <div>
            <div className={s.movedTitle}>Services configuration has moved</div>
            <div className={s.movedSub}>WiFi, pool, spa, dining, and custom services are now in <strong>Services</strong>.</div>
          </div>
        </div>
      </div>

      {/* ── POS Integration ─────────────────────────────────── */}
      <div className={s.sectionLabel} style={{ marginTop: 28 }}>POS &amp; Integrations</div>
      <div className={s.grid}>
        <POSIntegration hotelId={HOTEL_ID} />
      </div>
    </div>
  )
}
