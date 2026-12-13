/**
 * Menu — menu management page for hotel admins.
 * View all items, toggle availability (86 items), add/edit items,
 * filter by category, and see dietary tags.
 */
import React, { useState, useEffect } from 'react'
import {
  collection, onSnapshot, doc, updateDoc, addDoc, serverTimestamp
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import ImportModal from '../components/ImportModal'
import styles from './Menu.module.css'

const HOTEL_ID   = import.meta.env.VITE_HOTEL_ID || 'demo-hotel'
const CATEGORIES = ['all', 'starters', 'mains', 'breads', 'desserts', 'beverages']
const DIETARY    = ['veg', 'vegan', 'jain', 'gluten-free', 'contains-nuts']

const EMPTY_ITEM = {
  name: '', category: 'mains', price: '', emoji: '🍽',
  description: '', available: true, dietary: []
}

export default function Menu() {
  const [items, setItems]           = useState([])
  const [category, setCategory]     = useState('all')
  const [showImport, setShowImport] = useState(false)
  const [showForm, setShowForm]     = useState(false)
  const [editId, setEditId]         = useState(null)
  const [form, setForm]             = useState(EMPTY_ITEM)
  const [saving, setSaving]         = useState(false)
  const [search, setSearch]         = useState('')

  useEffect(() => {
    return onSnapshot(
      collection(db, 'hotels', HOTEL_ID, 'menu'),
      snap => setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    )
  }, [])

  const toggle = async (id, available) => {
    await updateDoc(doc(db, 'hotels', HOTEL_ID, 'menu', id), { available: !available })
  }

  const openAdd = () => {
    setForm(EMPTY_ITEM)
    setEditId(null)
    setShowForm(true)
  }

  const openEdit = (item) => {
    setForm({ ...item })
    setEditId(item.id)
    setShowForm(true)
  }

  const save = async () => {
    if (!form.name || !form.price) return
    setSaving(true)
    try {
      const payload = {
        name: form.name,
        category: form.category,
        price: Number(form.price),
        emoji: form.emoji || '🍽',
        description: form.description,
        available: form.available,
        dietary: form.dietary || [],
      }
      if (editId) {
        await updateDoc(doc(db, 'hotels', HOTEL_ID, 'menu', editId), payload)
      } else {
        await addDoc(collection(db, 'hotels', HOTEL_ID, 'menu'), {
          ...payload,
          created_at: serverTimestamp()
        })
      }
      setShowForm(false)
    } finally {
      setSaving(false)
    }
  }

  const toggleDietary = (tag) => {
    setForm(f => ({
      ...f,
      dietary: f.dietary.includes(tag)
        ? f.dietary.filter(t => t !== tag)
        : [...f.dietary, tag]
    }))
  }

  const filtered = items.filter(item => {
    if (category !== 'all' && item.category !== category) return false
    if (search && !item.name.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const catCount = (cat) => items.filter(i => cat === 'all' ? true : i.category === cat).length
  const available = items.filter(i => i.available).length

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Menu Management</h1>
          <p className={styles.sub}>{available} of {items.length} items available</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setShowImport(true)} style={{ background: 'linear-gradient(135deg,#6D28D9,#7C3AED)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            ✦ AI Import
          </button>
          <button className={styles.addBtn} onClick={openAdd}>+ Add Item</button>
        </div>
      </div>
      {showImport && <ImportModal target="menu" onClose={() => setShowImport(false)} onCommit={() => setShowImport(false)} />}

      {/* Category tabs */}
      <div className={styles.tabs}>
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            className={`${styles.tab} ${category === cat ? styles.tabActive : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat.charAt(0).toUpperCase() + cat.slice(1)}
            <span className={styles.tabCount}>{catCount(cat)}</span>
          </button>
        ))}
        <input
          className={styles.search}
          placeholder="Search items…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Grid */}
      <div className={styles.grid}>
        {filtered.length === 0 && (
          <div className={styles.empty}>No items in this category</div>
        )}
        {filtered.map(item => (
          <div key={item.id} className={`${styles.card} ${!item.available ? styles.cardUnavailable : ''}`}>
            <div className={styles.cardTop}>
              <span className={styles.emoji}>{item.emoji}</span>
              <div className={styles.cardMeta}>
                <span className={styles.catTag}>{item.category}</span>
                {item.dietary?.map(tag => (
                  <span key={tag} className={styles.dietTag}>{tag}</span>
                ))}
              </div>
            </div>
            <div className={styles.cardName}>{item.name}</div>
            <div className={styles.cardDesc}>{item.description}</div>
            <div className={styles.cardBottom}>
              <span className={styles.price}>₹{item.price}</span>
              <div className={styles.cardActions}>
                <button className={styles.editBtn} onClick={() => openEdit(item)}>Edit</button>
                <button
                  className={`${styles.toggleBtn} ${item.available ? styles.toggle86 : styles.toggleOn}`}
                  onClick={() => toggle(item.id, item.available)}
                >
                  {item.available ? '86 Item' : 'Make Available'}
                </button>
              </div>
            </div>
            {!item.available && <div className={styles.unavailBadge}>UNAVAILABLE</div>}
          </div>
        ))}
      </div>

      {/* Add/Edit modal */}
      {showForm && (
        <div className={styles.overlay} onClick={() => setShowForm(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{editId ? 'Edit Item' : 'Add Menu Item'}</h3>
              <button className={styles.closeBtn} onClick={() => setShowForm(false)}>✕</button>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.label}>Name *</label>
                <input className={styles.input} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Dal Makhani" />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Price (₹) *</label>
                <input className={styles.input} type="number" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} placeholder="420" />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Category</label>
                <select className={styles.select} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  {CATEGORIES.filter(c => c !== 'all').map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Emoji</label>
                <input className={styles.input} value={form.emoji} onChange={e => setForm(f => ({ ...f, emoji: e.target.value }))} placeholder="Icon" maxLength={2} />
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Description</label>
              <textarea className={styles.textarea} rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Slow-cooked lentils in rich tomato sauce…" />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Dietary Tags</label>
              <div className={styles.dietRow}>
                {DIETARY.map(tag => (
                  <button
                    key={tag}
                    className={`${styles.dietToggle} ${form.dietary?.includes(tag) ? styles.dietActive : ''}`}
                    onClick={() => toggleDietary(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.switchRow}>
                <span className={styles.label}>Available</span>
                <div
                  className={`${styles.switch} ${form.available ? styles.switchOn : ''}`}
                  onClick={() => setForm(f => ({ ...f, available: !f.available }))}
                >
                  <div className={styles.switchThumb} />
                </div>
              </label>
            </div>

            <div className={styles.modalActions}>
              <button className={styles.cancelBtn} onClick={() => setShowForm(false)}>Cancel</button>
              <button className={styles.saveBtn} onClick={save} disabled={saving}>
                {saving ? 'Saving…' : editId ? 'Save Changes' : 'Add Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
