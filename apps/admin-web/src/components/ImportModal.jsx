/**
 * ImportModal — AI Photo/PDF Onboarding via Gemini Vision
 * Drop a menu card photo, scanned PDF, or roster image →
 * Gemini extracts items → preview/edit → one-click commit to Firestore.
 *
 * Props:
 *   target   : 'menu' | 'services' | 'rooms' | 'staff'
 *   onClose  : () => void
 *   onCommit : (items) => void   called after successful commit
 */
import React, { useState, useRef, useCallback } from 'react'

const API = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_BACKEND_URL || 'https://aura-v2-backend-633286673637.us-central1.run.app'
const HOTEL_ID = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'

const TARGET_LABELS = {
  menu:     { label: 'Menu Items',    emoji: '🍽', hint: 'Upload a photo of your menu card, PDF menu, or printed food list.' },
  services: { label: 'Services',      emoji: '💆', hint: 'Upload a spa menu, services brochure, or activity list.' },
  rooms:    { label: 'Rooms',         emoji: '🏨', hint: 'Upload a room list, floor plan legend, or room category document.' },
  staff:    { label: 'Staff Roster',  emoji: '👥', hint: 'Upload a staff list, HR roster, or printed employee sheet.' },
}

export default function ImportModal({ target, onClose, onCommit }) {
  const [phase, setPhase]       = useState('upload')   // upload | parsing | preview | committing | done
  const [file, setFile]         = useState(null)
  const [preview, setPreview]   = useState(null)        // image preview URL
  const [items, setItems]       = useState([])
  const [error, setError]       = useState('')
  const [editIdx, setEditIdx]   = useState(null)
  const fileRef = useRef()

  const cfg = TARGET_LABELS[target] || { label: 'Items', emoji: '📄', hint: '' }

  const onFileChange = useCallback((f) => {
    if (!f) return
    setFile(f)
    setError('')
    if (f.type.startsWith('image/')) {
      const url = URL.createObjectURL(f)
      setPreview(url)
    } else {
      setPreview(null)
    }
  }, [])

  const onDrop = useCallback((e) => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f) onFileChange(f)
  }, [onFileChange])

  const handleParse = async () => {
    if (!file) return
    setPhase('parsing')
    setError('')
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('target', target)
      form.append('hotel_id', HOTEL_ID)

      const res = await fetch(`${API}/api/admin/import-parse`, { method: 'POST', body: form })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `HTTP ${res.status}`)
      }
      const data = await res.json()
      setItems(data.items || [])
      setPhase('preview')
    } catch (e) {
      setError(e.message)
      setPhase('upload')
    }
  }

  const handleCommit = async () => {
    setPhase('committing')
    setError('')
    try {
      const res = await fetch(`${API}/api/admin/import-commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hotel_id: HOTEL_ID, target, items }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `HTTP ${res.status}`)
      }
      const data = await res.json()
      setPhase('done')
      onCommit?.(data)
    } catch (e) {
      setError(e.message)
      setPhase('preview')
    }
  }

  const removeItem = (i) => setItems(prev => prev.filter((_, idx) => idx !== i))
  const updateItem = (i, key, val) => setItems(prev => prev.map((it, idx) => idx === i ? { ...it, [key]: val } : it))

  return (
    <div style={overlay}>
      <div style={modal}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <span style={{ fontSize: 24 }}>{cfg.emoji}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>
              AI Import — {cfg.label}
            </div>
            <div style={{ fontSize: 12, color: 'var(--dim)' }}>Powered by Gemini Vision</div>
          </div>
          <button onClick={onClose} style={closeBtn}>✕</button>
        </div>

        {/* Error */}
        {error && (
          <div style={{ background: 'rgba(220,38,38,.1)', border: '1px solid rgba(220,38,38,.3)', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: '#EF4444', marginBottom: 14 }}>
            ⚠ {error}
          </div>
        )}

        {/* Upload phase */}
        {phase === 'upload' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--dim)', marginBottom: 12 }}>{cfg.hint}</div>
            <div
              style={dropZone(!!preview)}
              onDrop={onDrop}
              onDragOver={e => e.preventDefault()}
              onClick={() => fileRef.current?.click()}
            >
              {preview
                ? <img src={preview} alt="preview" style={{ maxHeight: 180, maxWidth: '100%', borderRadius: 8, objectFit: 'contain' }} />
                : (
                  <>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>📎</div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)' }}>Drop file here or click to browse</div>
                    <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 4 }}>Supports JPG, PNG, WebP, PDF · Max 20MB</div>
                  </>
                )
              }
              {file && (
                <div style={{ marginTop: 8, fontSize: 11, color: 'var(--dim)' }}>
                  {file.name} ({(file.size / 1024).toFixed(0)} KB)
                </div>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={e => onFileChange(e.target.files[0])} />
            <button
              onClick={handleParse}
              disabled={!file}
              style={{ ...primaryBtn, opacity: file ? 1 : 0.5, marginTop: 16, width: '100%' }}
            >
              ✦ Analyse with Gemini
            </button>
          </>
        )}

        {/* Parsing phase */}
        {phase === 'parsing' && (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <div style={{ fontSize: 28, marginBottom: 12 }}>✦</div>
            <div style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>Gemini is reading your document…</div>
            <div style={{ fontSize: 12, color: 'var(--dim)' }}>Extracting {cfg.label.toLowerCase()}, prices and details</div>
            <div style={spinner} />
          </div>
        )}

        {/* Preview phase */}
        {phase === 'preview' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                Found {items.length} {cfg.label.toLowerCase()} — review before importing
              </div>
              <button onClick={() => setPhase('upload')} style={ghostBtn}>← Retry</button>
            </div>
            <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
              {items.map((item, i) => (
                <div key={i} style={itemRow}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {editIdx === i
                      ? <input
                          autoFocus
                          value={item.name || ''}
                          onChange={e => updateItem(i, 'name', e.target.value)}
                          onBlur={() => setEditIdx(null)}
                          style={inlineInput}
                        />
                      : <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--text)', cursor: 'pointer' }} onClick={() => setEditIdx(i)}>
                          {item.name || (item.room_number ? `Room ${item.room_number}` : 'Unnamed')}
                        </div>
                    }
                    <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 2 }}>
                      {item.category || item.category_name || item.department || item.role || ''}
                      {item.floor != null ? ` · Floor ${item.floor}` : ''}
                      {item.price != null && item.price > 0 ? ` · ₹${item.price}` : ''}
                      {item.duration_min ? ` · ${item.duration_min} min` : ''}
                      {item.dietary_tags?.length ? ` · ${item.dietary_tags.join(', ')}` : ''}
                      {item.mobile ? ` · ${item.mobile}` : ''}
                    </div>
                  </div>
                  <button onClick={() => removeItem(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--dim)', fontSize: 14, padding: '2px 6px' }}>✕</button>
                </div>
              ))}
            </div>
            <button onClick={handleCommit} disabled={items.length === 0} style={{ ...primaryBtn, width: '100%', opacity: items.length ? 1 : 0.5 }}>
              Import {items.length} {cfg.label} to AURA
            </button>
          </>
        )}

        {/* Committing phase */}
        {phase === 'committing' && (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <div style={spinner} />
            <div style={{ fontWeight: 600, color: 'var(--text)', marginTop: 16 }}>Saving to AURA…</div>
          </div>
        )}

        {/* Done phase */}
        {phase === 'done' && (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)', marginBottom: 6 }}>
              {cfg.label} imported successfully!
            </div>
            <div style={{ fontSize: 12, color: 'var(--dim)', marginBottom: 20 }}>
              The page will refresh to show your new {cfg.label.toLowerCase()}.
            </div>
            <button onClick={onClose} style={{ ...primaryBtn }}>Done</button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Styles ─────────────────────────────────────────────────────────────── */
const overlay = {
  position: 'fixed', inset: 0, zIndex: 2000,
  background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: 16,
}
const modal = {
  background: 'var(--bg2)',
  border: '1px solid var(--border)',
  borderRadius: 16,
  padding: 24,
  width: '100%',
  maxWidth: 520,
  maxHeight: '90vh',
  overflowY: 'auto',
  boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
}
const dropZone = (hasPreview) => ({
  border: '2px dashed var(--border)',
  borderRadius: 12,
  padding: hasPreview ? '12px' : '32px 16px',
  textAlign: 'center',
  cursor: 'pointer',
  transition: 'border-color .2s',
  background: 'var(--bg3)',
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  minHeight: hasPreview ? 'auto' : 140,
})
const primaryBtn = {
  background: 'linear-gradient(135deg, #6D28D9, #7C3AED)',
  color: '#fff', border: 'none', borderRadius: 8,
  padding: '10px 20px', fontSize: 13, fontWeight: 700,
  cursor: 'pointer',
}
const ghostBtn = {
  background: 'transparent', border: '1px solid var(--border)',
  borderRadius: 8, padding: '6px 12px', fontSize: 11,
  color: 'var(--dim)', cursor: 'pointer',
}
const closeBtn = {
  background: 'transparent', border: '1px solid var(--border)',
  borderRadius: 8, width: 30, height: 30,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  cursor: 'pointer', color: 'var(--dim)', fontSize: 14,
}
const itemRow = {
  display: 'flex', alignItems: 'flex-start', gap: 8,
  background: 'var(--bg3)', border: '1px solid var(--border)',
  borderRadius: 8, padding: '8px 10px',
}
const inlineInput = {
  background: 'var(--bg)', border: '1px solid var(--primary)',
  borderRadius: 4, padding: '2px 6px', fontSize: 12,
  color: 'var(--text)', width: '100%',
}
const spinner = {
  width: 32, height: 32, borderRadius: '50%',
  border: '3px solid var(--border)', borderTopColor: 'var(--primary)',
  animation: 'spin .8s linear infinite', margin: '16px auto 0',
}
