/**
 * Services page — configure hotel facilities and compendium.
 * Guests can ask Aura about WiFi, pool, spa, etc. — Aura answers from this data.
 */
import React, { useState, useEffect } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import ImportModal from '../components/ImportModal'
import s from './Services.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

// ─── SVG Icon helper ─────────────────────────────────────────────────────────
const SvcIcon = ({ children }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    {children}
  </svg>
)

const SERVICE_ICONS = {
  wifi:       <SvcIcon><path d="M5 12.55a11 11 0 0114.08 0"/><path d="M1.42 9a16 16 0 0121.16 0"/><path d="M8.53 16.11a6 6 0 016.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></SvcIcon>,
  pool:       <SvcIcon><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></SvcIcon>,
  gym:        <SvcIcon><path d="M4 12h16"/><rect x="2" y="8" width="4" height="8" rx="1"/><rect x="18" y="8" width="4" height="8" rx="1"/><rect x="6" y="6" width="3" height="12" rx="1"/><rect x="15" y="6" width="3" height="12" rx="1"/></SvcIcon>,
  restaurant: <SvcIcon><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></SvcIcon>,
  spa:        <SvcIcon><path d="M17 8C8 10 5.9 16.17 3.82 21.34"/><path d="M5.9 19.09c-.38-6.84 2.5-12.47 11.1-14.09"/></SvcIcon>,
  checkout:   <SvcIcon><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="9" y1="6" x2="10" y2="6"/><line x1="14" y1="6" x2="15" y2="6"/><line x1="9" y1="10" x2="10" y2="10"/><line x1="14" y1="10" x2="15" y2="10"/><line x1="9" y1="14" x2="10" y2="14"/><line x1="14" y1="14" x2="15" y2="14"/><path d="M10 22v-4h4v4"/></SvcIcon>,
  parking:    <SvcIcon><rect x="2" y="2" width="20" height="20" rx="2"/><path d="M9 17V7h4a3 3 0 010 6H9"/></SvcIcon>,
  room_service: <SvcIcon><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></SvcIcon>,
  bar:        <SvcIcon><path d="M8 21h8"/><path d="M12 15v6"/><path d="M6 3h12l-6 8z"/></SvcIcon>,
  business_center: <SvcIcon><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/></SvcIcon>,
  star:       <SvcIcon><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></SvcIcon>,
}

const EditIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
)
const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
  </svg>
)
const ChevronUp = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="18 15 12 9 6 15"/>
  </svg>
)
const ChevronDown = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9"/>
  </svg>
)
const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
)

// ─── Pre-built service templates ──────────────────────────────────────────────
const PRESET_SERVICES = [
  {
    id: 'wifi',
    icon: 'wifi',
    name: 'WiFi',
    description: 'Internet access credentials and coverage info',
    fields: [
      { key: 'network',  label: 'Network Name',  type: 'text',     placeholder: 'e.g. LeelaPalace_Guest' },
      { key: 'password', label: 'Password',       type: 'text',     placeholder: 'e.g. welcome2024' },
      { key: 'notes',    label: 'Notes',          type: 'textarea', placeholder: 'e.g. Available throughout the property, 24/7' },
    ],
  },
  {
    id: 'pool',
    icon: 'pool',
    name: 'Pool',
    description: 'Swimming pool hours, location, and details',
    fields: [
      { key: 'hours',    label: 'Hours',           type: 'text',     placeholder: 'e.g. 6:00 AM – 10:00 PM' },
      { key: 'location', label: 'Location',         type: 'text',     placeholder: 'e.g. Ground floor, Garden Wing' },
      { key: 'heated',   label: 'Heated Pool?',     type: 'toggle' },
      { key: 'notes',    label: 'Additional Notes', type: 'textarea', placeholder: "e.g. Towels provided, children's pool available" },
    ],
  },
  {
    id: 'gym',
    icon: 'gym',
    name: 'Fitness Center',
    description: 'Gym hours, equipment, and trainer availability',
    fields: [
      { key: 'hours',     label: 'Hours',              type: 'text',     placeholder: 'e.g. Open 24 hours' },
      { key: 'location',  label: 'Location',            type: 'text',     placeholder: 'e.g. Level B1, North Tower' },
      { key: 'equipment', label: 'Key Equipment',       type: 'textarea', placeholder: 'e.g. Treadmills, free weights, yoga mats' },
      { key: 'trainer',   label: 'Personal Trainer?',   type: 'toggle' },
      { key: 'notes',     label: 'Notes',               type: 'textarea', placeholder: 'e.g. Complimentary for all guests' },
    ],
  },
  {
    id: 'restaurant',
    icon: 'restaurant',
    name: 'Restaurant',
    description: 'Dining hours, cuisine types, and reservation info',
    fields: [
      { key: 'name',        label: 'Restaurant Name',         type: 'text',     placeholder: 'e.g. The Grand Dining' },
      { key: 'hours',       label: 'Hours',                   type: 'text',     placeholder: 'e.g. 7:00 AM – 11:00 PM' },
      { key: 'cuisine',     label: 'Cuisine',                 type: 'text',     placeholder: 'e.g. Indian, Continental, Local Goan' },
      { key: 'dress',       label: 'Dress Code',              type: 'text',     placeholder: 'e.g. Smart casual' },
      { key: 'reservations', label: 'Reservations Required?', type: 'toggle' },
      { key: 'notes',       label: 'Notes',                   type: 'textarea', placeholder: 'e.g. Vegetarian, vegan, and Jain options available' },
    ],
  },
  {
    id: 'spa',
    icon: 'spa',
    name: 'Spa & Wellness',
    description: 'Spa services, hours, and booking policy',
    fields: [
      { key: 'name',    label: 'Spa Name',               type: 'text',     placeholder: 'e.g. Leela Spa' },
      { key: 'hours',   label: 'Hours',                   type: 'text',     placeholder: 'e.g. 9:00 AM – 9:00 PM' },
      { key: 'services', label: 'Key Services',           type: 'textarea', placeholder: 'e.g. Swedish massage, Ayurvedic treatments, facials' },
      { key: 'booking', label: 'Prior Booking Required?', type: 'toggle' },
      { key: 'contact', label: 'Booking Contact',         type: 'text',     placeholder: 'e.g. Ext. 302 or spa@leela.com' },
      { key: 'notes',   label: 'Notes',                   type: 'textarea', placeholder: 'e.g. Couples packages available' },
    ],
  },
  {
    id: 'checkout',
    icon: 'checkout',
    name: 'Check-out Policy',
    description: 'Standard checkout time and late checkout options',
    fields: [
      { key: 'time',          label: 'Standard Check-out', type: 'text',     placeholder: 'e.g. 12:00 PM (noon)' },
      { key: 'late_checkout', label: 'Late Check-out',     type: 'textarea', placeholder: 'e.g. Available until 2:00 PM on request, subject to availability. Charges may apply.' },
      { key: 'early_checkin', label: 'Early Check-in',     type: 'textarea', placeholder: 'e.g. Available from 10:00 AM on request, subject to availability.' },
      { key: 'notes',         label: 'Notes',              type: 'textarea', placeholder: 'e.g. Luggage storage available 24/7 for early arrivals' },
    ],
  },
  {
    id: 'parking',
    icon: 'parking',
    name: 'Parking',
    description: 'Parking type, availability, and rates',
    fields: [
      { key: 'type',  label: 'Parking Type', type: 'select', options: ['Complimentary Valet', 'Paid Valet', 'Self-parking', 'Both Valet & Self'] },
      { key: 'rate',  label: 'Rate',          type: 'text',     placeholder: 'e.g. Complimentary / ₹200 per day' },
      { key: 'notes', label: 'Notes',         type: 'textarea', placeholder: 'e.g. EV charging available, 24-hour access' },
    ],
  },
  {
    id: 'room_service',
    icon: 'room_service',
    name: 'Room Service',
    description: 'In-room dining hours and ordering info',
    fields: [
      { key: 'hours', label: 'Hours',       type: 'text',     placeholder: 'e.g. 7:00 AM – 11:30 PM (24 hrs for select items)' },
      { key: 'notes', label: 'Menu Notes',  type: 'textarea', placeholder: 'e.g. Full menu until 11 PM, limited menu overnight' },
    ],
  },
  {
    id: 'bar',
    icon: 'bar',
    name: 'Bar / Lounge',
    description: 'Bar hours and offerings',
    fields: [
      { key: 'name',  label: 'Bar/Lounge Name', type: 'text',     placeholder: 'e.g. Sunset Lounge' },
      { key: 'hours', label: 'Hours',           type: 'text',     placeholder: 'e.g. 5:00 PM – 1:00 AM' },
      { key: 'notes', label: 'Notes',           type: 'textarea', placeholder: 'e.g. Live music on Fridays and Saturdays' },
    ],
  },
  {
    id: 'business_center',
    icon: 'business_center',
    name: 'Business Center',
    description: 'Business facilities, hours, and equipment',
    fields: [
      { key: 'hours',      label: 'Hours',       type: 'text',     placeholder: 'e.g. 8:00 AM – 8:00 PM' },
      { key: 'facilities', label: 'Facilities',  type: 'textarea', placeholder: 'e.g. Printing, scanning, fax, meeting rooms, secretarial services' },
      { key: 'notes',      label: 'Notes',       type: 'textarea', placeholder: 'e.g. Meeting rooms require advance booking' },
    ],
  },
]

// ─── Service field renderer ───────────────────────────────────────────────────
function ServiceField({ field, value, onChange }) {
  if (field.type === 'toggle') {
    return (
      <div className={s.svcToggleRow}>
        <span className={s.svcToggleLabel}>{field.label}</span>
        <button
          className={`${s.svcToggle} ${value ? s.svcToggleOn : ''}`}
          onClick={() => onChange(!value)}
          type="button"
        >
          <span className={s.svcToggleThumb} />
        </button>
        <span className={s.svcToggleVal}>{value ? 'Yes' : 'No'}</span>
      </div>
    )
  }
  if (field.type === 'select') {
    return (
      <>
        <label className={s.svcFieldLabel}>{field.label}</label>
        <select className={s.input} value={value || field.options[0]} onChange={e => onChange(e.target.value)}>
          {field.options.map(o => <option key={o}>{o}</option>)}
        </select>
      </>
    )
  }
  if (field.type === 'textarea') {
    return (
      <>
        <label className={s.svcFieldLabel}>{field.label}</label>
        <textarea className={`${s.input} ${s.textarea}`} value={value || ''} placeholder={field.placeholder}
          onChange={e => onChange(e.target.value)} rows={2} />
      </>
    )
  }
  return (
    <>
      <label className={s.svcFieldLabel}>{field.label}</label>
      <input className={s.input} type="text" value={value || ''} placeholder={field.placeholder}
        onChange={e => onChange(e.target.value)} />
    </>
  )
}

// ─── Single preset service card ───────────────────────────────────────────────
function ServiceCard({ preset, data, onChange }) {
  const [expanded, setExpanded] = useState(false)
  const enabled = data?.enabled ?? false

  const toggle = (e) => {
    e.stopPropagation()
    onChange({ ...(data || {}), enabled: !enabled })
    if (!enabled) setExpanded(true)
  }

  const setField = (key, val) => onChange({ ...(data || {}), enabled: true, [key]: val })

  return (
    <div className={`${s.svcCard} ${enabled ? s.svcCardOn : ''}`}>
      <div className={s.svcCardHeader} onClick={() => enabled && setExpanded(e => !e)}>
        <div className={s.svcCardLeft}>
          <span className={s.svcIcon}>{SERVICE_ICONS[preset.icon] || SERVICE_ICONS.star}</span>
          <div>
            <div className={s.svcName}>{preset.name}</div>
            {!expanded && enabled && <div className={s.svcPreview}>{data?.hours || data?.network || data?.time || data?.name || 'Configured'}</div>}
            {!enabled && <div className={s.svcDesc}>{preset.description}</div>}
          </div>
        </div>
        <div className={s.svcCardRight}>
          {enabled && <span className={s.svcExpandArrow}>{expanded ? <ChevronUp /> : <ChevronDown />}</span>}
          <button
            className={`${s.svcEnableBtn} ${enabled ? s.svcEnableBtnOn : ''}`}
            onClick={toggle}
            type="button"
          >
            {enabled ? <><CheckIcon /> Active</> : '+ Enable'}
          </button>
        </div>
      </div>

      {enabled && expanded && (
        <div className={s.svcFields}>
          {preset.fields.map(f => (
            <div key={f.key} className={s.svcFieldRow}>
              <ServiceField field={f} value={data?.[f.key]} onChange={val => setField(f.key, val)} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Custom service card ──────────────────────────────────────────────────────
function CustomServiceCard({ svc, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(!svc.name)
  const [local, setLocal] = useState({ ...svc })

  const save = () => {
    onUpdate(local)
    setEditing(false)
  }

  if (!editing) {
    return (
      <div className={`${s.svcCard} ${s.svcCardOn}`}>
        <div className={s.svcCardHeader}>
          <div className={s.svcCardLeft}>
            <span className={s.svcIcon}>{SERVICE_ICONS[svc.icon] || SERVICE_ICONS.star}</span>
            <div>
              <div className={s.svcName}>{svc.name || 'Unnamed Service'}</div>
              {svc.description && <div className={s.svcPreview}>{svc.description.substring(0, 60)}{svc.description.length > 60 ? '…' : ''}</div>}
            </div>
          </div>
          <div className={s.svcCardRight}>
            <button className={s.svcIconBtn} onClick={() => setEditing(true)} title="Edit"><EditIcon /></button>
            <button className={s.svcIconBtn} onClick={onDelete} title="Delete"><TrashIcon /></button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`${s.svcCard} ${s.svcCardOn}`}>
      <div className={s.svcFields}>
        <div className={s.svcCustomRow}>
          <div style={{ flex: '0 0 60px' }}>
            <label className={s.svcFieldLabel}>Icon ID</label>
            <input className={s.input} style={{ textAlign: 'center', fontSize: 11 }}
              value={local.icon || ''} placeholder="star"
              onChange={e => setLocal(l => ({ ...l, icon: e.target.value }))} />
          </div>
          <div style={{ flex: 1 }}>
            <label className={s.svcFieldLabel}>Service Name</label>
            <input className={s.input} value={local.name || ''} placeholder="e.g. Helipad, Ayurveda Centre, Cycling Trails"
              onChange={e => setLocal(l => ({ ...l, name: e.target.value }))} />
          </div>
        </div>
        <div>
          <label className={s.svcFieldLabel}>Description / Details (Aura will tell guests this)</label>
          <textarea className={`${s.input} ${s.textarea}`} value={local.description || ''} rows={3}
            placeholder="e.g. Helipad available for private transfers. Contact concierge 24 hours in advance. Capacity: 1 aircraft."
            onChange={e => setLocal(l => ({ ...l, description: e.target.value }))} />
        </div>
        <div className={s.svcCustomActions}>
          <button className={s.saveBtn} onClick={save}>Save Service</button>
          {svc.name && <button className={s.testBtn} onClick={() => setEditing(false)}>Cancel</button>}
        </div>
      </div>
    </div>
  )
}

// ─── Main Services page ───────────────────────────────────────────────────────
export default function Services() {
  const [services,       setServices]       = useState({})
  const [customServices, setCustomServices] = useState([])
  const [saved,          setSaved]          = useState(false)
  const [loaded,         setLoaded]         = useState(false)
  const [showImport,     setShowImport]     = useState(false)
  const [showPresets,    setShowPresets]    = useState(false)

  useEffect(() => {
    getDoc(doc(db, 'hotels', HOTEL_ID)).then(snap => {
      if (snap.exists()) {
        const d = snap.data()
        setServices(d.services || {})
        setCustomServices(d.custom_services || [])
      }
      setLoaded(true)
    }).catch(() => setLoaded(true))
  }, [])

  const setService = (id, data) => setServices(sv => ({ ...sv, [id]: data }))

  const addCustomService = () => {
    setCustomServices(cs => [...cs, { id: `custom_${Date.now()}`, icon: 'star', name: '', description: '' }])
  }

  const updateCustomService = (index, data) => {
    setCustomServices(cs => {
      const updated = [...cs]
      updated[index] = data
      return updated
    })
  }

  const deleteCustomService = (index) => {
    setCustomServices(cs => cs.filter((_, i) => i !== index))
  }

  const saveServices = async () => {
    await setDoc(doc(db, 'hotels', HOTEL_ID), {
      services:        services,
      custom_services: customServices,
    }, { merge: true })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const activeCount = PRESET_SERVICES.filter(p => services?.[p.id]?.enabled).length
    + (customServices?.length || 0)

  if (!loaded) return <div className={s.loading}>Loading…</div>

  return (
    <div className={s.page}>
      <div className={s.pageHeader}>
        <div>
          <h1>Services</h1>
          <div className={s.headerSub}>Configure your hotel's services — guests can explore these in the app</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setShowPresets(p => !p)} className={s.testBtn}>
            {showPresets ? 'Hide Templates' : 'Standard Templates (10)'}
          </button>
          <button onClick={() => setShowImport(true)} style={{ background: 'linear-gradient(135deg,#6D28D9,#7C3AED)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            ✦ AI Import
          </button>
        </div>
      </div>
      {showImport && (
        <ImportModal
          target="services"
          onClose={() => setShowImport(false)}
          onCommit={() => {
            setShowImport(false)
            getDoc(doc(db, 'hotels', HOTEL_ID)).then(snap => {
              if (snap.exists()) {
                const d = snap.data()
                setServices(d.services || {})
                setCustomServices(d.custom_services || [])
              }
            }).catch(() => {})
          }}
        />
      )}

      <div className={s.sectionLabel}>
        Hotel Services &amp; Compendium
        {activeCount > 0 && <span className={s.svcCount}>{activeCount} active</span>}
      </div>
      <div className={s.sectionDesc}>
        Tell Aura about your hotel's facilities and services. Guests can ask "What's the WiFi password?", "When does the pool close?", "How do I book a spa appointment?" — Aura answers using exactly what you configure here.
      </div>

      {(() => {
        const visiblePresets = showPresets
          ? PRESET_SERVICES
          : PRESET_SERVICES.filter(p => services?.[p.id]?.enabled)
        if (visiblePresets.length === 0 && customServices.length === 0) {
          return (
            <div style={{ padding: '28px 20px', textAlign: 'center', background: 'var(--bg2)', border: '1px dashed var(--border)', borderRadius: 12, marginBottom: 18, color: 'var(--dim)', fontSize: 13 }}>
              No services configured yet. Use <strong>✦ AI Import</strong>, click <strong>Standard Templates (10)</strong>, or add a custom service below.
            </div>
          )
        }
        return (
          <div className={s.svcGrid}>
            {visiblePresets.map(preset => (
              <ServiceCard
                key={preset.id}
                preset={preset}
                data={services?.[preset.id]}
                onChange={data => setService(preset.id, data)}
              />
            ))}
          </div>
        )
      })()}

      <div className={s.customSvcHeader}>
        <div className={s.customSvcTitle}>Custom Services</div>
        <div className={s.customSvcSub}>Add anything unique to your property — helipad, archery, heritage tour, dolphin watching, etc.</div>
      </div>

      <div className={s.svcGrid}>
        {customServices.map((svc, i) => (
          <CustomServiceCard
            key={svc.id || i}
            svc={svc}
            onUpdate={data => updateCustomService(i, data)}
            onDelete={() => deleteCustomService(i)}
          />
        ))}
        <button className={s.addSvcBtn} onClick={addCustomService}>
          <span className={s.addSvcPlus}>+</span>
          <span>Add Custom Service</span>
        </button>
      </div>

      <div className={s.saveRow}>
        <div className={s.saveHint}>Aura reads this data in real time — no restart needed after saving.</div>
        <button className={s.saveBtn} onClick={saveServices}>{saved ? 'Saved!' : 'Save Services'}</button>
      </div>
    </div>
  )
}
