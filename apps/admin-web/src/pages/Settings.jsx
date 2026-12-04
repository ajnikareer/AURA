/**
 * White-label settings page — hotel branding, avatar, theme.
 * Changes here flow to Guest PWA and Staff App via Firestore real-time.
 */
import React, { useState, useEffect } from 'react'
import { doc, updateDoc } from 'firebase/firestore'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { db, storage } from '../lib/firebase'
import { useHotelConfig } from '../hooks/useRealtime'
import s from './Settings.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const AVATARS   = ['mira', 'priya', 'arjun', 'leela']
const THEMES    = ['dark', 'light', 'auto']
const TEAL_PRESETS = ['#1EC8B0','#00BCD4','#26A69A','#00897B','#43A047']
const GOLD_PRESETS = ['#C9956C','#F9A825','#FF8F00','#E65100','#C62828']

export default function Settings() {
  const config  = useHotelConfig(HOTEL_ID)
  const [form, setForm]   = useState(null)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (config && !form) setForm({ ...config })
  }, [config])

  if (!form) return <div className={s.loading}>Loading settings…</div>

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }))

  const save = async () => {
    const ref2 = doc(db, 'hotels', HOTEL_ID)
    await updateDoc(ref2, {
      hotel_name:   form.hotel_name,
      avatar_id:    form.avatar_id,
      avatar_name:  form.avatar_name,
      brand_color:  form.brand_color,
      accent_color: form.accent_color,
      theme:        form.theme,
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const uploadLogo = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    const storageRef = ref(storage, `hotels/${HOTEL_ID}/logo`)
    await uploadBytes(storageRef, file)
    const url = await getDownloadURL(storageRef)
    await updateDoc(doc(db, 'hotels', HOTEL_ID), { logo_url: url })
    set('logo_url', url)
    setUploading(false)
  }

  return (
    <div className={s.page}>
      <div className={s.pageHeader}>
        <h1>White-label Settings</h1>
        <div className={s.headerSub}>Changes apply instantly across Guest PWA, Staff App & Admin UI</div>
      </div>

      <div className={s.grid}>
        {/* Hotel info */}
        <div className={s.card}>
          <h2 className={s.cardTitle}>Hotel Identity</h2>
          <label className={s.label}>Hotel Name</label>
          <input className={s.input} value={form.hotel_name||''} onChange={e => set('hotel_name', e.target.value)} />

          <label className={s.label}>Hotel Logo</label>
          <div className={s.logoRow}>
            {form.logo_url && <img src={form.logo_url} alt="logo" className={s.logoPreview} />}
            <label className={s.uploadBtn}>
              {uploading ? 'Uploading…' : 'Upload Logo'}
              <input type="file" accept="image/*" style={{ display:'none' }} onChange={uploadLogo} />
            </label>
          </div>
        </div>

        {/* AI Persona */}
        <div className={s.card}>
          <h2 className={s.cardTitle}>AI Concierge Persona</h2>
          <label className={s.label}>Persona Name (what guests call it)</label>
          <input className={s.input} value={form.avatar_name||''} onChange={e => set('avatar_name', e.target.value)} placeholder="e.g. Mira, Coral, Veda" />

          <label className={s.label}>Avatar Style</label>
          <div className={s.avatarRow}>
            {AVATARS.map(id => (
              <div key={id} className={`${s.avatarOpt} ${form.avatar_id === id ? s.avatarSel : ''}`}
                   onClick={() => set('avatar_id', id)}>
                <div className={s.avatarCircle} style={{ background: id === 'mira' ? '#7C5CBF' : id === 'priya' ? '#1E6A5A' : id === 'arjun' ? '#1A3060' : '#7A5020' }}>
                  {id[0].toUpperCase()}
                </div>
                <div className={s.avatarLabel}>{id.charAt(0).toUpperCase()+id.slice(1)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Brand colors */}
        <div className={s.card}>
          <h2 className={s.cardTitle}>Brand Colors</h2>
          <label className={s.label}>Primary Color (ring, chips, CTAs)</label>
          <div className={s.colorRow}>
            {TEAL_PRESETS.map(c => (
              <div key={c} className={`${s.colorSwatch} ${form.brand_color === c ? s.swatchSel : ''}`}
                   style={{ background: c }} onClick={() => set('brand_color', c)} />
            ))}
            <input type="color" className={s.colorPicker} value={form.brand_color||'#1EC8B0'} onChange={e => set('brand_color', e.target.value)} />
          </div>

          <label className={s.label} style={{ marginTop: 14 }}>Accent Color (gold elements, listening ring)</label>
          <div className={s.colorRow}>
            {GOLD_PRESETS.map(c => (
              <div key={c} className={`${s.colorSwatch} ${form.accent_color === c ? s.swatchSel : ''}`}
                   style={{ background: c }} onClick={() => set('accent_color', c)} />
            ))}
            <input type="color" className={s.colorPicker} value={form.accent_color||'#C9956C'} onChange={e => set('accent_color', e.target.value)} />
          </div>
        </div>

        {/* Theme */}
        <div className={s.card}>
          <h2 className={s.cardTitle}>App Theme</h2>
          <div className={s.themeRow}>
            {THEMES.map(t => (
              <div key={t} className={`${s.themeOpt} ${form.theme === t ? s.themeSel : ''}`} onClick={() => set('theme', t)}>
                <div className={s.themeIcon}>{t === 'dark' ? '🌙' : t === 'light' ? '☀️' : '⚡'}</div>
                <div className={s.themeLabel}>{t.charAt(0).toUpperCase()+t.slice(1)}</div>
              </div>
            ))}
          </div>

          {/* Live preview mini-phone */}
          <div className={s.previewLabel}>Live Preview</div>
          <div className={s.miniPhone} style={{ '--bp': form.brand_color||'#1EC8B0', '--ba': form.accent_color||'#C9956C' }}>
            <div className={s.mpBrand}>{form.hotel_name || 'Hotel Name'}</div>
            <div className={s.mpAvatar} style={{ background: form.brand_color||'#1EC8B0' }}>{(form.avatar_name||'M')[0]}</div>
            <div className={s.mpText}>Hi! I'm <strong>{form.avatar_name||'Mira'}</strong>. How can I help?</div>
            <div className={s.mpChip} style={{ borderColor: form.brand_color, color: form.brand_color }}>Room dining</div>
          </div>
        </div>
      </div>

      <div className={s.saveRow}>
        <button className={s.saveBtn} onClick={save}>{saved ? '✓ Saved!' : 'Save Changes'}</button>
      </div>
    </div>
  )
}
