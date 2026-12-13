import React, { useState, useEffect } from 'react'

const API_URL = import.meta.env.VITE_BACKEND_API_URL || 'https://aura-v2-backend-633286673637.us-central1.run.app'

const MOODS = [
  { id: 'foodie',   label: 'Foodie' },
  { id: 'heritage', label: 'Heritage' },
  { id: 'wellness', label: 'Wellness' },
  { id: 'evening',  label: 'Evening' },
]

export default function ExploreScreen({ hotelId = 'demo-hotel', roomNumber = '304', roomToken = null, onAskMira }) {
  const [mood, setMood]       = useState('foodie')
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({ hotel_id: hotelId, room: roomNumber, mood })
    if (roomToken) params.set('token', roomToken)

    fetch(`${API_URL}/api/guest/qloo-curate?${params.toString()}`)
      .then(r => r.json())
      .then(res => { if (active) { setData(res); setLoading(false) } })
      .catch(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [hotelId, roomNumber, roomToken, mood])

  const c = data?.curation || {}

  return (
    <div style={{ padding: '14px 14px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(109,40,217,0.14), rgba(16,185,129,0.10))',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '14px 16px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>
            Curated For Your Stay
          </div>
          <span style={{
            fontSize: 10, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
            background: 'rgba(124,58,237,0.14)', color: 'var(--primary)',
            border: '1px solid rgba(124,58,237,0.28)', whiteSpace: 'nowrap',
          }}>
            Qloo Taste AI
          </span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--dim)', marginTop: 4, lineHeight: 1.45 }}>
          {data?.based_on?.length
            ? `Personalized from your Room ${roomNumber} orders (${data.based_on.join(', ')})`
            : `Cultural dining, city itinerary & hotel pairings for Room ${roomNumber}`}
        </div>

        {/* Mood Chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
          {MOODS.map(m => {
            const active = mood === m.id
            return (
              <button
                key={m.id}
                onClick={() => setMood(m.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active ? '1px solid var(--primary)' : '1px solid var(--border)',
                  background: active ? 'var(--primary)' : 'var(--bg2)',
                  color: active ? '#FFFFFF' : 'var(--text)',
                }}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </div>

      {loading && (
        <div style={{
          padding: '28px 16px', textAlign: 'center', fontSize: 13, color: 'var(--dim)',
          background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 16,
        }}>
          Curating taste-matched picks with Qloo AI…
        </div>
      )}

      {!loading && c.dining?.length > 0 && (
        <SectionCard title="Taste-Matched Local Dining" badge={data?.source === 'qloo_live' ? 'Qloo Live' : 'Curated'}>
          {c.dining.map((item, i) => (
            <RowItem key={i} title={item.title} subtitle={item.subtitle} tag={item.tag} />
          ))}
        </SectionCard>
      )}

      {!loading && c.itinerary?.length > 0 && (
        <SectionCard title="Curated Evening & City Plan" badge="Itinerary">
          {c.itinerary.map((item, i) => (
            <div key={i} style={{
              display: 'flex', gap: 10, padding: '8px 0',
              borderBottom: i < c.itinerary.length - 1 ? '1px solid var(--border)' : 'none',
            }}>
              <span style={{
                fontSize: 11, fontWeight: 800, color: 'var(--primary)',
                minWidth: 58, paddingTop: 2,
              }}>
                {item.time}
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{item.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--dim)', marginTop: 2 }}>{item.detail}</div>
              </div>
            </div>
          ))}
        </SectionCard>
      )}

      {!loading && c.hotel_pairings?.length > 0 && (
        <SectionCard title="In-Hotel Cross-Domain Pairings" badge="1-Tap Mira">
          {c.hotel_pairings.map((item, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              padding: '8px 0',
              borderBottom: i < c.hotel_pairings.length - 1 ? '1px solid var(--border)' : 'none',
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{item.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--dim)', marginTop: 2 }}>{item.subtitle}</div>
              </div>
              {onAskMira && (
                <button
                  onClick={() => onAskMira(item.title)}
                  style={{
                    padding: '5px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                    background: 'rgba(124,58,237,0.12)', color: 'var(--primary)',
                    border: '1px solid rgba(124,58,237,0.28)', cursor: 'pointer', flexShrink: 0,
                  }}
                >
                  Ask Mira
                </button>
              )}
            </div>
          ))}
        </SectionCard>
      )}

      {!loading && c.vibe?.length > 0 && (
        <SectionCard title="Music & Ambient Vibe" badge="Mood">
          {c.vibe.map((item, i) => (
            <RowItem key={i} title={item.title} subtitle={item.subtitle} />
          ))}
        </SectionCard>
      )}
    </div>
  )
}

function SectionCard({ title, badge, children }) {
  return (
    <div style={{
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 16,
      padding: '14px 16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text)' }}>{title}</div>
        {badge && (
          <span style={{
            fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
            background: 'var(--bg3)', color: 'var(--dim)', border: '1px solid var(--border)',
          }}>
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

function RowItem({ title, subtitle, tag }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
      padding: '7px 0', borderBottom: '1px solid var(--border)',
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
        {subtitle && <div style={{ fontSize: 11.5, color: 'var(--dim)', marginTop: 2 }}>{subtitle}</div>}
      </div>
      {tag && (
        <span style={{
          fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
          background: 'rgba(16,185,129,0.12)', color: '#059669', whiteSpace: 'nowrap',
        }}>
          {tag}
        </span>
      )}
    </div>
  )
}
