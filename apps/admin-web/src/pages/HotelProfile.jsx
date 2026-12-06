/**
 * Hotel Profile page — hotel info configuration.
 * Changes flow to Guest PWA via Firestore real-time (useHotelConfig hook).
 */
import React, { useState, useEffect } from 'react'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import s from './HotelProfile.module.css'

const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

export default function HotelProfile() {
  const [hotelName,    setHotelName]    = useState('')
  const [tagline,      setTagline]      = useState('')
  const [starRating,   setStarRating]   = useState(5)
  const [brandColor,   setBrandColor]   = useState('#7C3AED')
  const [logoUrl,      setLogoUrl]      = useState('')
  const [address,      setAddress]      = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')

  const [infoSaved,    setInfoSaved]    = useState(false)
  const [loaded,       setLoaded]       = useState(false)

  useEffect(() => {
    getDoc(doc(db, 'hotels', HOTEL_ID)).then(snap => {
      if (snap.exists()) {
        const d = snap.data()
        setHotelName(d.hotel_name    || '')
        setTagline(d.tagline         || '')
        setStarRating(d.star_rating  ?? 5)
        setBrandColor(d.brand_color  || '#7C3AED')
        setLogoUrl(d.logo_url        || '')
        setAddress(d.address         || '')
        setContactPhone(d.contact_phone || '')
        setContactEmail(d.contact_email || '')
      }
      setLoaded(true)
    }).catch(() => setLoaded(true))
  }, [])

  const saveHotelInfo = async () => {
    await updateDoc(doc(db, 'hotels', HOTEL_ID), {
      hotel_name:    hotelName,
      tagline:       tagline,
      star_rating:   starRating,
      brand_color:   brandColor,
      logo_url:      logoUrl,
      address:       address,
      contact_phone: contactPhone,
      contact_email: contactEmail,
    })
    setInfoSaved(true)
    setTimeout(() => setInfoSaved(false), 2000)
  }

  if (!loaded) return <div className={s.loading}>Loading…</div>

  return (
    <div className={s.page}>
      <div className={s.pageHeader}>
        <h1>Hotel Profile</h1>
        <div className={s.headerSub}>Configure your hotel's public identity — changes apply instantly to the Guest PWA</div>
      </div>

      {/* ── Hotel Info ───────────────────────────────────────────────────── */}
      <div className={s.sectionLabel}>Hotel Info</div>
      <div className={s.card}>
        <div className={s.fieldGrid}>
          <div className={s.fieldFull}>
            <label className={s.label}>Hotel Name</label>
            <input className={s.input} value={hotelName} onChange={e => setHotelName(e.target.value)} placeholder="e.g. The Leela Palace" />
          </div>

          <div className={s.fieldFull}>
            <label className={s.label}>Tagline</label>
            <input className={s.input} value={tagline} onChange={e => setTagline(e.target.value)} placeholder="e.g. Where luxury meets comfort" />
          </div>

          <div>
            <label className={s.label}>Star Rating</label>
            <div className={s.starRow}>
              {[1, 2, 3, 4, 5].map(n => (
                <button
                  key={n}
                  type="button"
                  className={`${s.starBtn} ${n <= starRating ? s.starOn : ''}`}
                  onClick={() => setStarRating(n)}
                  aria-label={`${n} star`}
                >
                  ★
                </button>
              ))}
              <span className={s.starValue}>{starRating}-Star</span>
            </div>
          </div>

          <div>
            <label className={s.label}>Brand Color</label>
            <div className={s.colorRow}>
              <input type="color" className={s.colorPicker} value={brandColor} onChange={e => setBrandColor(e.target.value)} />
              <span className={s.colorHex}>{brandColor}</span>
            </div>
          </div>

          <div className={s.fieldFull}>
            <label className={s.label}>Logo URL</label>
            <input className={s.input} value={logoUrl} onChange={e => setLogoUrl(e.target.value)} placeholder="https://..." />
          </div>

          <div className={s.fieldFull}>
            <label className={s.label}>Address</label>
            <textarea className={`${s.input} ${s.textarea}`} value={address} onChange={e => setAddress(e.target.value)} rows={2} placeholder="123 Palace Road, City, State 000000" />
          </div>

          <div>
            <label className={s.label}>Contact Phone</label>
            <input className={s.input} value={contactPhone} onChange={e => setContactPhone(e.target.value)} placeholder="+91 98765 43210" />
          </div>

          <div>
            <label className={s.label}>Contact Email</label>
            <input className={s.input} type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} placeholder="concierge@hotel.com" />
          </div>
        </div>

        <div className={s.saveRow}>
          <button className={s.saveBtn} onClick={saveHotelInfo}>
            {infoSaved ? '✓ Saved' : 'Save Hotel Info'}
          </button>
        </div>
      </div>

    </div>
  )
}
