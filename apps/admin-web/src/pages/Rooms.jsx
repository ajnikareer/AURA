/**
 * Rooms — Room inventory setup with categories, room management, and QR codes.
 * NOT a vacancy tracker — this is for configuring the hotel's room inventory.
 */
import React, { useState, useEffect } from 'react'
import {
  collection, doc, onSnapshot, setDoc, deleteDoc, addDoc, updateDoc
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { mintSignedGuestUrl } from '../lib/roomToken'
import ImportModal from '../components/ImportModal'
import s from './Rooms.module.css'

const HOTEL_ID   = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const HOTEL_NAME = import.meta.env.VITE_HOTEL_NAME || 'AURA Hotel'
const GUEST_BASE = import.meta.env.VITE_GUEST_PWA_URL || 'https://aura-guest.web.app'

/* ── SVG Icon helpers ───────────────────────────────── */
const svgProps = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }

const PlusIcon    = (p) => <svg {...svgProps} {...p}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
const PrintIcon   = (p) => <svg {...svgProps} {...p}><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
const ChevronDown = (p) => <svg {...svgProps} {...p}><polyline points="6 9 12 15 18 9"/></svg>
const ChevronRight= (p) => <svg {...svgProps} {...p}><polyline points="9 18 15 12 9 6"/></svg>
const EditIcon    = (p) => <svg {...svgProps} {...p}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
const TrashIcon   = (p) => <svg {...svgProps} {...p}><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
const QRIcon      = (p) => <svg {...svgProps} {...p}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="3" height="3"/><line x1="21" y1="14" x2="21" y2="17"/><line x1="14" y1="21" x2="17" y2="21"/></svg>
const LayersIcon  = (p) => <svg {...svgProps} {...p}><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
const DoorIcon    = (p) => <svg {...svgProps} {...p}><path d="M2 4v16"/><path d="M2 8h18a2 2 0 012 2v10"/><path d="M2 17h20"/><path d="M6 8v-2a2 2 0 012-2h8a2 2 0 012 2v2"/></svg>
const CloseIcon   = (p) => <svg {...svgProps} {...p}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
const TagIcon     = (p) => <svg {...svgProps} {...p}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>

/* ── QR helpers (kept from original) ────────────────── */
function guestUrl(roomNumber) {
  return `${GUEST_BASE}?hotel=${encodeURIComponent(HOTEL_ID)}&room=${encodeURIComponent(roomNumber)}`
}

function qrSrc(roomNumber, size = 250) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(guestUrl(roomNumber))}`
}

function printAllQRs(rooms) {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>AURA Room QR Codes — ${HOTEL_NAME}</title>
      <style>
        body { font-family: system-ui, sans-serif; padding: 20px; }
        h1 { font-size: 16px; color: #666; margin-bottom: 20px; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; }
        .qr-card { border: 1px solid #eee; border-radius: 10px; padding: 16px; text-align: center; page-break-inside: avoid; }
        .room-num { font-size: 18px; font-weight: 700; margin: 8px 0 2px; }
        .hotel { font-size: 10px; color: #888; }
        .tagline { font-size: 9px; color: #aaa; margin-top: 4px; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <h1>${HOTEL_NAME} — Room QR Codes</h1>
      <div class="grid">
        ${rooms.map(r => `
          <div class="qr-card">
            <img src="${`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(guestUrl(r.room_number))}`}" width="150" height="150" />
            <div class="room-num">Room ${r.room_number}</div>
            <div class="hotel">${HOTEL_NAME}</div>
            <div class="tagline">Scan to connect with your AI concierge</div>
          </div>
        `).join('')}
      </div>
      <script>window.onload = () => window.print()<\/script>
    </body>
    </html>
  `
  const w = window.open('', '_blank')
  w.document.write(html)
  w.document.close()
}

/* ── Empty forms ────────────────────────────────────── */
const EMPTY_CATEGORY = { name: '', description: '', featuresInput: '', max_occupancy: 2, base_rate: '' }
const EMPTY_ROOM     = { room_number: '', floor: 1, category_id: '' }

/* ═══════ MAIN COMPONENT ═══════ */
export default function Rooms() {
  const [rooms, setRooms]           = useState([])
  const [showImport, setShowImport] = useState(false)
  const [categories, setCategories] = useState([])
  const [expanded, setExpanded]     = useState({})       // categoryId → bool
  const [modal, setModal]           = useState(null)      // null | 'addCategory' | 'editCategory' | 'addRoom' | 'editRoom' | 'qr'
  const [catForm, setCatForm]       = useState(EMPTY_CATEGORY)
  const [roomForm, setRoomForm]     = useState(EMPTY_ROOM)
  const [editId, setEditId]         = useState(null)      // id being edited
  const [saving, setSaving]         = useState(false)
  const [msg, setMsg]               = useState('')
  const [qrRoom, setQrRoom]         = useState(null)

  /* ── Firestore listeners ── */
  useEffect(() => {
    const unsubRooms = onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'rooms'),
      snap => setRooms(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
    const unsubCats = onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'room_categories'),
      snap => setCategories(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
    return () => { unsubRooms(); unsubCats() }
  }, [])

  /* ── Derived data ── */
  const sortedRooms = [...rooms].sort((a, b) =>
    (a.room_number || a.id).localeCompare(b.room_number || b.id, undefined, { numeric: true })
  )

  const roomsByCategory = {}
  const uncategorized = []
  sortedRooms.forEach(r => {
    if (r.category_id && categories.some(c => c.id === r.category_id)) {
      if (!roomsByCategory[r.category_id]) roomsByCategory[r.category_id] = []
      roomsByCategory[r.category_id].push(r)
    } else {
      uncategorized.push(r)
    }
  })

  /* ── Toggle category expand ── */
  const toggle = (id) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }))

  /* ── Open modals ── */
  function openAddCategory() {
    setCatForm(EMPTY_CATEGORY); setEditId(null); setMsg(''); setModal('addCategory')
  }
  function openEditCategory(cat) {
    setCatForm({
      name: cat.name || '',
      description: cat.description || '',
      featuresInput: (cat.features || []).join(', '),
      max_occupancy: cat.max_occupancy || 2,
      base_rate: cat.base_rate || '',
    })
    setEditId(cat.id); setMsg(''); setModal('editCategory')
  }
  function openAddRoom() {
    setRoomForm({ ...EMPTY_ROOM, category_id: categories[0]?.id || '' })
    setEditId(null); setMsg(''); setModal('addRoom')
  }
  function openEditRoom(room) {
    setRoomForm({
      room_number: room.room_number || room.id,
      floor: room.floor || 1,
      category_id: room.category_id || '',
    })
    setEditId(room.id); setMsg(''); setModal('editRoom')
  }
  const [qrUrl, setQrUrl]         = useState('')
  const [qrSigned, setQrSigned]   = useState(false)

  async function openQR(room) {
    setQrRoom(room)
    setQrUrl(guestUrl(room.room_number))
    setQrSigned(false)
    setModal('qr')
    const { url, signed } = await mintSignedGuestUrl(GUEST_BASE, HOTEL_ID, room.room_number)
    setQrUrl(url)
    setQrSigned(signed)
  }
  function closeModal() { setModal(null); setMsg(''); setEditId(null) }

  /* ── Save category ── */
  async function saveCategory() {
    if (!catForm.name.trim()) { setMsg('Category name is required.'); return }
    setSaving(true); setMsg('')
    const features = catForm.featuresInput.split(',').map(f => f.trim()).filter(Boolean)
    const data = {
      name: catForm.name.trim(),
      description: catForm.description.trim(),
      features,
      max_occupancy: Number(catForm.max_occupancy) || 2,
      base_rate: Number(catForm.base_rate) || 0,
    }
    try {
      if (modal === 'editCategory' && editId) {
        await updateDoc(doc(db, 'hotels', HOTEL_ID, 'room_categories', editId), data)
        setMsg('Category updated.')
      } else {
        await addDoc(collection(db, 'hotels', HOTEL_ID, 'room_categories'), data)
        setMsg('Category created.')
        setCatForm(EMPTY_CATEGORY)
      }
    } catch (e) { setMsg('Error: ' + e.message) }
    setSaving(false)
  }

  /* ── Delete category ── */
  async function deleteCategory() {
    if (!editId) return
    const mapped = sortedRooms.filter(r => r.category_id === editId)
    if (mapped.length > 0) { setMsg(`Cannot delete — ${mapped.length} rooms are mapped to this category.`); return }
    if (!window.confirm('Delete this category?')) return
    try {
      await deleteDoc(doc(db, 'hotels', HOTEL_ID, 'room_categories', editId))
      closeModal()
    } catch (e) { setMsg('Error: ' + e.message) }
  }

  /* ── Save room ── */
  async function saveRoom() {
    const num = roomForm.room_number.toString().trim()
    if (!num) { setMsg('Room number is required.'); return }
    setSaving(true); setMsg('')
    const data = {
      room_number: num,
      floor: Number(roomForm.floor) || 1,
      category_id: roomForm.category_id || null,
    }
    try {
      if (modal === 'editRoom' && editId) {
        await setDoc(doc(db, 'hotels', HOTEL_ID, 'rooms', editId), data, { merge: true })
        setMsg('Room updated.')
      } else {
        await setDoc(doc(db, 'hotels', HOTEL_ID, 'rooms', num), {
          ...data,
          status: 'available',
          guest_name: null,
        })
        setMsg('Room added.')
        setRoomForm(prev => ({ ...prev, room_number: '' }))
      }
    } catch (e) { setMsg('Error: ' + e.message) }
    setSaving(false)
  }

  /* ── Delete room ── */
  async function deleteRoom(roomId) {
    if (!window.confirm(`Delete room ${roomId}? This cannot be undone.`)) return
    try { await deleteDoc(doc(db, 'hotels', HOTEL_ID, 'rooms', roomId)) }
    catch (e) { alert('Error: ' + e.message) }
  }

  /* ── Render ── */
  return (
    <div className={s.page}>
      {/* ── Header ── */}
      <div className={s.pageHeader}>
        <div>
          <h1 className={s.title}>Rooms</h1>
          <p className={s.subtitle}>Room inventory setup and QR code management</p>
        </div>
        <div className={s.statsRow}>
          <span className={s.statPill}>{categories.length} Categories</span>
          <span className={s.statPill}>{rooms.length} Rooms</span>
        </div>
      </div>

      {/* ── Top Action Buttons ── */}
      <div className={s.actionRow}>
        <button onClick={() => setShowImport(true)} style={{ background: 'linear-gradient(135deg,#6D28D9,#7C3AED)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          ✦ AI Import
        </button>
        <button className={s.btnPrimary} onClick={openAddCategory}>
          <LayersIcon width={14} height={14} /> Add Room Category
        </button>
        <button className={s.btnPrimary} onClick={openAddRoom}>
          <DoorIcon width={14} height={14} /> Add Room
        </button>
        <button className={s.btnSecondary} onClick={() => printAllQRs(sortedRooms)} disabled={rooms.length === 0}>
          <PrintIcon width={14} height={14} /> Print QR Codes
        </button>
      </div>
      {showImport && <ImportModal target="rooms" onClose={() => setShowImport(false)} onCommit={() => setShowImport(false)} />}

      {/* ── Categories + Rooms ── */}
      <div className={s.catList}>
        {categories.length === 0 && uncategorized.length === 0 && (
          <div className={s.emptyState}>
            <LayersIcon width={40} height={40} style={{ color: 'var(--muted)' }} />
            <div className={s.emptyText}>No room categories yet. Start by adding a category, then add rooms to it.</div>
          </div>
        )}

        {categories.map(cat => {
          const catRooms = roomsByCategory[cat.id] || []
          const isOpen = expanded[cat.id]
          return (
            <div key={cat.id} className={s.catSection}>
              <div className={s.catHeader} onClick={() => toggle(cat.id)}>
                <span className={s.catChevron}>
                  {isOpen ? <ChevronDown width={16} height={16} /> : <ChevronRight width={16} height={16} />}
                </span>
                <div className={s.catInfo}>
                  <span className={s.catName}>{cat.name}</span>
                  <span className={s.catCount}>{catRooms.length} room{catRooms.length !== 1 ? 's' : ''}</span>
                </div>
                <div className={s.catTags}>
                  {(cat.features || []).slice(0, 4).map((f, i) => (
                    <span key={i} className={s.featureTag}>{f}</span>
                  ))}
                  {(cat.features || []).length > 4 && <span className={s.featureTag}>+{cat.features.length - 4}</span>}
                </div>
                {cat.base_rate > 0 && <span className={s.rateLabel}>₹{cat.base_rate}/night</span>}
                <button className={s.iconBtn} onClick={(e) => { e.stopPropagation(); openEditCategory(cat) }} title="Edit category">
                  <EditIcon width={13} height={13} />
                </button>
              </div>

              {isOpen && (
                <div className={s.catBody}>
                  {cat.description && <p className={s.catDesc}>{cat.description}</p>}
                  {catRooms.length === 0 ? (
                    <div className={s.noRooms}>No rooms in this category yet</div>
                  ) : (
                    <div className={s.roomTable}>
                      <div className={s.roomTableHead}>
                        <span>Room</span><span>Floor</span><span className={s.roomActionsHead}>Actions</span>
                      </div>
                      {catRooms.map(r => (
                        <RoomRow key={r.id} room={r} onEdit={() => openEditRoom(r)} onQR={() => openQR(r)} onDelete={() => deleteRoom(r.id)} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {/* Uncategorized rooms */}
        {uncategorized.length > 0 && (
          <div className={s.catSection}>
            <div className={s.catHeader} onClick={() => toggle('__uncategorized')}>
              <span className={s.catChevron}>
                {expanded['__uncategorized'] ? <ChevronDown width={16} height={16} /> : <ChevronRight width={16} height={16} />}
              </span>
              <div className={s.catInfo}>
                <span className={s.catName}>Uncategorized</span>
                <span className={s.catCount}>{uncategorized.length} room{uncategorized.length !== 1 ? 's' : ''}</span>
              </div>
            </div>
            {expanded['__uncategorized'] && (
              <div className={s.catBody}>
                <div className={s.roomTable}>
                  <div className={s.roomTableHead}>
                    <span>Room</span><span>Floor</span><span className={s.roomActionsHead}>Actions</span>
                  </div>
                  {uncategorized.map(r => (
                    <RoomRow key={r.id} room={r} onEdit={() => openEditRoom(r)} onQR={() => openQR(r)} onDelete={() => deleteRoom(r.id)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ═══ ADD / EDIT CATEGORY MODAL ═══ */}
      {(modal === 'addCategory' || modal === 'editCategory') && (
        <div className={s.overlay} onClick={closeModal}>
          <div className={s.panel} onClick={e => e.stopPropagation()}>
            <div className={s.panelHeader}>
              <h2>{modal === 'editCategory' ? 'Edit Category' : 'New Room Category'}</h2>
              <button className={s.closeBtn} onClick={closeModal}><CloseIcon width={14} height={14} /></button>
            </div>

            {msg && <div className={s.msgBanner}>{msg}</div>}

            <div className={s.formField}>
              <label className={s.label}>Category Name <span className={s.required}>*</span></label>
              <input className={s.input} value={catForm.name} onChange={e => setCatForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Deluxe Suite" />
            </div>

            <div className={s.formField}>
              <label className={s.label}>Description</label>
              <textarea className={s.textarea} value={catForm.description} onChange={e => setCatForm(f => ({ ...f, description: e.target.value }))} placeholder="Spacious rooms with city view..." rows={3} />
            </div>

            <div className={s.formField}>
              <label className={s.label}>Features <span className={s.hint}>(comma-separated)</span></label>
              <input className={s.input} value={catForm.featuresInput} onChange={e => setCatForm(f => ({ ...f, featuresInput: e.target.value }))} placeholder="Wi-Fi, AC, Mini Bar, Balcony" />
              {catForm.featuresInput && (
                <div className={s.tagPreview}>
                  {catForm.featuresInput.split(',').map(f => f.trim()).filter(Boolean).map((f, i) => (
                    <span key={i} className={s.featureTag}>{f}</span>
                  ))}
                </div>
              )}
            </div>

            <div className={s.formRow}>
              <div className={s.formField}>
                <label className={s.label}>Max Occupancy</label>
                <input type="number" className={s.input} value={catForm.max_occupancy} min={1} onChange={e => setCatForm(f => ({ ...f, max_occupancy: e.target.value }))} />
              </div>
              <div className={s.formField}>
                <label className={s.label}>Base Rate (₹)</label>
                <input type="number" className={s.input} value={catForm.base_rate} min={0} onChange={e => setCatForm(f => ({ ...f, base_rate: e.target.value }))} placeholder="0" />
              </div>
            </div>

            <div className={s.panelActions}>
              <button className={s.btnPrimary} onClick={saveCategory} disabled={saving}>
                {saving ? 'Saving...' : modal === 'editCategory' ? 'Update Category' : 'Create Category'}
              </button>
              {modal === 'editCategory' && (
                <button className={s.btnDanger} onClick={deleteCategory}>
                  <TrashIcon width={13} height={13} /> Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ ADD / EDIT ROOM MODAL ═══ */}
      {(modal === 'addRoom' || modal === 'editRoom') && (
        <div className={s.overlay} onClick={closeModal}>
          <div className={s.panel} onClick={e => e.stopPropagation()}>
            <div className={s.panelHeader}>
              <h2>{modal === 'editRoom' ? `Edit Room ${editId}` : 'Add Room'}</h2>
              <button className={s.closeBtn} onClick={closeModal}><CloseIcon width={14} height={14} /></button>
            </div>

            {msg && <div className={s.msgBanner}>{msg}</div>}

            <div className={s.formField}>
              <label className={s.label}>Room Number <span className={s.required}>*</span></label>
              <input className={s.input} value={roomForm.room_number} onChange={e => setRoomForm(f => ({ ...f, room_number: e.target.value }))} placeholder="e.g. 101" disabled={modal === 'editRoom'} />
              {modal === 'editRoom' && <span className={s.hint}>Room number cannot be changed after creation.</span>}
            </div>

            <div className={s.formField}>
              <label className={s.label}>Floor</label>
              <input type="number" className={s.input} value={roomForm.floor} min={1} onChange={e => setRoomForm(f => ({ ...f, floor: e.target.value }))} placeholder="1" />
            </div>

            <div className={s.formField}>
              <label className={s.label}>Category</label>
              <select className={s.select} value={roomForm.category_id} onChange={e => setRoomForm(f => ({ ...f, category_id: e.target.value }))}>
                <option value="">— No category —</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className={s.panelActions}>
              <button className={s.btnPrimary} onClick={saveRoom} disabled={saving}>
                {saving ? 'Saving...' : modal === 'editRoom' ? 'Update Room' : 'Add Room'}
              </button>
              {modal === 'editRoom' && (
                <button className={s.btnDanger} onClick={() => { deleteRoom(editId); closeModal() }}>
                  <TrashIcon width={13} height={13} /> Delete Room
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ QR MODAL ═══ */}
      {modal === 'qr' && qrRoom && (
        <div className={s.overlay} onClick={closeModal}>
          <div className={s.qrModal} onClick={e => e.stopPropagation()}>
            <div className={s.panelHeader}>
              <h2>QR Code — Room {qrRoom.room_number}</h2>
              <button className={s.closeBtn} onClick={closeModal}><CloseIcon width={14} height={14} /></button>
            </div>
            <div className={s.qrCenter}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrUrl || guestUrl(qrRoom.room_number))}`} alt={`QR for Room ${qrRoom.room_number}`} className={s.qrImg} />
              <div className={s.qrRoomNum}>Room {qrRoom.room_number} {qrSigned ? '🔒' : ''}</div>
              <div className={s.qrHotel}>{HOTEL_NAME}</div>
              <div className={s.qrTagline}>{qrSigned ? 'Signed JWT Room Token · Scan to connect' : 'Scan to connect with your AI concierge'}</div>
            </div>
            <div className={s.panelActions}>
              <button className={s.btnPrimary} onClick={() => window.print()}>
                <PrintIcon width={14} height={14} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Print
              </button>
              <button className={s.btnSecondary} onClick={closeModal}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Room row inside category ── */
function RoomRow({ room, onEdit, onQR, onDelete }) {
  return (
    <div className={s.roomRow}>
      <span className={s.roomNum}>{room.room_number}</span>
      <span className={s.roomFloor}>Floor {room.floor || '—'}</span>
      <div className={s.roomActions}>
        <button className={s.iconBtn} onClick={onQR} title="QR Code"><QRIcon width={13} height={13} /></button>
        <button className={s.iconBtn} onClick={onEdit} title="Edit room"><EditIcon width={13} height={13} /></button>
        <button className={`${s.iconBtn} ${s.iconBtnDanger}`} onClick={onDelete} title="Delete room"><TrashIcon width={13} height={13} /></button>
      </div>
    </div>
  )
}
