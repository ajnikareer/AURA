import React, { useState } from 'react'

/* ── SVG Icon Components ──────────────────────────────── */
const WifiIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.55a11 11 0 0114.08 0"/><path d="M1.42 9a16 16 0 0121.16 0"/><path d="M8.53 16.11a6 6 0 016.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>
  </svg>
)
const PoolIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 20c2-1 4 1 6 0s4-1 6 0 4 1 6 0"/><path d="M2 17c2-1 4 1 6 0s4-1 6 0 4 1 6 0"/><line x1="8" y1="4" x2="8" y2="14"/><line x1="16" y1="4" x2="16" y2="14"/><path d="M8 8h8"/>
  </svg>
)
const GymIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 4v16"/><path d="M18 4v16"/><path d="M6 12h12"/><rect x="3" y="7" width="3" height="10" rx="1"/><rect x="18" y="7" width="3" height="10" rx="1"/>
  </svg>
)
const UtensilsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>
  </svg>
)
const SpaIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
)
const ClockIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
)
const CarIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 17h14"/><path d="M6 9l1.5-4.5A1 1 0 018.44 4h7.12a1 1 0 01.94.5L18 9"/><rect x="3" y="9" width="18" height="8" rx="2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>
  </svg>
)
const DiningIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 17h14"/><path d="M12 3v2"/><path d="M6 17a6 6 0 0112 0"/>
  </svg>
)
const DrinkIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 22h8"/><path d="M12 11v11"/><path d="M20 2l-8 10-8-10h16z"/>
  </svg>
)
const BriefcaseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/>
  </svg>
)
const SparkleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3z"/>
  </svg>
)
const ChevronRight = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
)
const BackArrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="15 18 9 12 15 6"/>
  </svg>
)
const MicIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="1" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0014 0"/><line x1="12" y1="19" x2="12" y2="23"/>
  </svg>
)

const SVC_ICONS = {
  wifi:         WifiIcon,
  pool:         PoolIcon,
  gym:          GymIcon,
  restaurant:   UtensilsIcon,
  spa:          SpaIcon,
  checkout:     ClockIcon,
  parking:      CarIcon,
  room_service: DiningIcon,
  bar:          DrinkIcon,
  business_center: BriefcaseIcon,
}

const SVC_META = {
  wifi:         { label:'WiFi' },
  pool:         { label:'Swimming Pool' },
  gym:          { label:'Gym & Fitness' },
  restaurant:   { label:'Restaurant' },
  spa:          { label:'Spa' },
  checkout:     { label:'Checkout' },
  parking:      { label:'Parking' },
  room_service: { label:'Room Service' },
  bar:          { label:'Bar & Lounge' },
  business_center: { label:'Business Center' },
}

export default function ServicesScreen({ config, onAskMira }) {
  const [selected, setSelected] = useState(null)

  const services    = config?.services    || {}
  const customSvcs  = config?.custom_services || []

  // Build list from enabled services
  const svcList = Object.entries(services)
    .filter(([, v]) => v?.enabled !== false)
    .map(([key, val]) => ({ key, val, meta: SVC_META[key] || { label: key }, IconComp: SVC_ICONS[key] || SparkleIcon }))

  customSvcs.forEach((cs, i) => {
    if (cs.enabled !== false) svcList.push({ key:`custom_${i}`, val:cs, meta:{ label:cs.name }, IconComp: SparkleIcon })
  })

  if (selected) {
    return <ServiceDetail svc={selected} onBack={() => setSelected(null)} onAskMira={onAskMira} />
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      <div style={{ background:'rgba(255,255,255,0.72)', backdropFilter:'blur(8px)', borderBottom:'1px solid var(--border)', padding:'44px 18px 14px' }}>
        <div style={{ fontSize:16, fontWeight:800, color:'var(--text)' }}>Hotel Services</div>
        <div style={{ fontSize:10, color:'var(--dim)', marginTop:2 }}>{config?.hotelName || 'Your Hotel'}</div>
      </div>
      <div style={{ flex:1, overflowY:'auto', padding:'10px 12px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, paddingBottom:90, alignContent:'start' }}>
        {svcList.map(({ key, val, meta, IconComp }) => (
          <button key={key} onClick={() => setSelected({ key, val, meta, IconComp })}
            style={{ background:'rgba(255,255,255,0.72)', borderRadius:14, padding:'14px 12px', border:'1px solid rgba(255,255,255,0.88)', display:'flex', flexDirection:'column', alignItems:'center', gap:8, textAlign:'center', cursor:'pointer', backdropFilter:'blur(8px)', boxShadow:'0 2px 8px rgba(124,58,237,.04)', width:'100%' }}>
            <div style={{ width:40, height:40, borderRadius:12, background:'rgba(124,58,237,.08)', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--primary)', flexShrink:0 }}>
              <IconComp />
            </div>
            <div>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--text)' }}>{val.name || meta.label}</div>
              <div style={{ fontSize:10, color:'var(--dim)', marginTop:2 }}>
                {val.hours || val.network || val.rate || val.cuisine || val.equipment || ''}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

function ServiceDetail({ svc, onBack, onAskMira }) {
  const { key, val, meta, IconComp } = svc

  // Build info rows
  const rows = []
  if (val.hours)       rows.push(['Hours',    val.hours])
  if (val.location)    rows.push(['Location', val.location])
  if (val.network)     rows.push(['Network',  val.network])
  if (val.password)    rows.push(['Password', val.password])
  if (val.contact)     rows.push(['Contact',  val.contact])
  if (val.time)        rows.push(['Checkout', val.time])
  if (val.late_checkout) rows.push(['Late out', val.late_checkout])
  if (val.early_checkin) rows.push(['Early in', val.early_checkin])
  if (val.rate)        rows.push(['Rate',     val.rate])
  if (val.cuisine)     rows.push(['Cuisine',  val.cuisine])
  if (val.dress)       rows.push(['Dress',    val.dress])
  if (val.equipment)   rows.push(['Equipment',val.equipment])
  if (val.services)    rows.push(['Services', val.services])
  if (val.type)        rows.push(['Type',     val.type])

  const askMiraLabel = {
    spa: 'Ask Mira to Book',
    room_service: 'Ask Mira to Order',
    restaurant: 'Ask About the Menu',
    default: 'Ask Mira',
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {/* Hero */}
      <div style={{ background:'linear-gradient(135deg, #6D28D9, #9333EA)', padding:'52px 20px 24px', position:'relative', flexShrink:0 }}>
        <button onClick={onBack} style={{ position:'absolute', top:48, left:16, background:'rgba(255,255,255,.15)', border:'none', color:'white', borderRadius:20, padding:'4px 12px', fontSize:12, fontWeight:600, cursor:'pointer', display:'flex', alignItems:'center', gap:4 }}>
          <BackArrow /> Back
        </button>
        <div style={{ marginBottom:8, color:'white' }}>{IconComp ? <IconComp /> : null}</div>
        <div style={{ fontSize:16, fontWeight:800, color:'white' }}>{val.name || meta.label}</div>
        {val.hours && <div style={{ fontSize:11, color:'rgba(255,255,255,.75)', marginTop:4 }}>{val.hours}</div>}
      </div>
      {/* Body */}
      <div style={{ flex:1, overflowY:'auto', padding:16, display:'flex', flexDirection:'column', gap:10, paddingBottom:16 }}>
        {rows.length > 0 && (
          <div style={{ background:'rgba(255,255,255,0.72)', border:'1px solid rgba(255,255,255,0.88)', borderRadius:14, padding:14, backdropFilter:'blur(8px)', boxShadow:'0 2px 8px rgba(124,58,237,.04)' }}>
            {rows.map(([label, value], i) => (
              <div key={i} style={{ display:'flex', alignItems:'flex-start', gap:10, padding:'7px 0', borderBottom: i < rows.length-1 ? '1px solid var(--border)' : 'none' }}>
                <div style={{ fontSize:10, fontWeight:700, color:'var(--dim)', width:76, flexShrink:0, paddingTop:1, textTransform:'uppercase', letterSpacing:'0.04em' }}>{label}</div>
                <div style={{ fontSize:12, color:'var(--text)', flex:1, lineHeight:1.5, fontWeight: label === 'Password' ? 700 : 400 }}>{value}</div>
              </div>
            ))}
          </div>
        )}
        {val.notes && (
          <div style={{ background:'rgba(255,255,255,0.72)', border:'1px solid rgba(255,255,255,0.88)', borderRadius:14, padding:14, backdropFilter:'blur(8px)', fontSize:12, color:'var(--dim)', lineHeight:1.6 }}>{val.notes}</div>
        )}
        {val.description && (
          <div style={{ background:'rgba(255,255,255,0.72)', border:'1px solid rgba(255,255,255,0.88)', borderRadius:14, padding:14, backdropFilter:'blur(8px)', fontSize:12, color:'var(--dim)', lineHeight:1.6 }}>{val.description}</div>
        )}
        {/* Ask Mira CTA */}
        <button
          onClick={() => onAskMira(val.name || meta.label, key)}
          style={{ background:'linear-gradient(135deg, #6D28D9, #9333EA)', color:'white', border:'none', borderRadius:16, padding:'14px 20px', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center', gap:10, boxShadow:'0 4px 16px rgba(124,58,237,.3)', cursor:'pointer', marginTop:'auto' }}
        >
          <span style={{ display:'flex', alignItems:'center' }}><MicIcon /></span>
          <div style={{ textAlign:'left' }}>
            <div>{askMiraLabel[key] || askMiraLabel.default}</div>
            <div style={{ fontSize:10, opacity:.8, fontWeight:400, marginTop:1 }}>She'll check availability & confirm</div>
          </div>
        </button>
      </div>
    </div>
  )
}
