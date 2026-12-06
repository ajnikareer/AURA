/**
 * DynamicContentZone — the "live canvas" middle section.
 * Shows context-relevant content based on what the AI is discussing.
 *
 * Content types:
 *   topics     -> 3 quick-start topic cards (default)
 *   menu       -> menu item cards from the discussion
 *   order_build -> order receipt being built in real-time
 *   spa_slots  -> available spa time slots
 *   order_confirmed -> confirmed order with ETA
 *   tracking   -> order status tracker
 */
import React from 'react'
import styles from './DynamicContentZone.module.css'

/* SVG Icons */
const UtensilsIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2"/><line x1="7" y1="2" x2="7" y2="22"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>
  </svg>
)

const SpaIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
)

const ClockIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
)

const CheckIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
)

export default function DynamicContentZone({ content }) {
  const type = content?.type

  // 'idle' and 'topics' are handled by parent (App.jsx shows empty placeholder)
  // DCZ only renders when AI has pushed real content
  if (!type || type === 'idle' || type === 'topics') return null

  return (
    <div className={styles.zone}>
      {type === 'menu'            && <MenuView items={content.items} />}
      {type === 'order_build'     && <OrderBuildView items={content.items} total={content.total} />}
      {type === 'spa_slots'       && <SpaView slots={content.slots} date={content.date} />}
      {type === 'order_confirmed' && <OrderConfirmedView order={content.order} />}
      {type === 'tracking'        && <TrackingView status={content.status} eta={content.eta} />}
    </div>
  )
}

/* ── Topic Cards (idle) ─────────────────────────────── */
function TopicsView() {
  const topics = [
    { icon: <UtensilsIcon size={14} />, title: 'Room Dining',  sub: 'Browse menu / place order',  color: 'rgba(124,58,237,.12)' },
    { icon: <SpaIcon size={14} />, title: 'Spa & Wellness', sub: 'Book / schedule treatments', color: 'rgba(167,139,250,.12)'  },
    { icon: <ClockIcon size={14} />,  title: 'Hotel Info',   sub: 'Amenities / hours / map',    color: 'rgba(100,120,200,.12)' },
  ]
  return (
    <>
      <div className={styles.sectionLabel}>What can I help with?</div>
      {topics.map(t => (
        <div key={t.title} className={styles.topicCard}>
          <div className={styles.topicIcon} style={{ background: t.color, color: 'var(--primary)' }}>{t.icon}</div>
          <div className={styles.topicText}>
            <div className={styles.topicTitle}>{t.title}</div>
            <div className={styles.topicSub}>{t.sub}</div>
          </div>
          <div className={styles.arrow}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </div>
        </div>
      ))}
    </>
  )
}

/* ── Menu Cards ─────────────────────────────────────── */
function MenuView({ items = [] }) {
  return (
    <>
      <div className={styles.sectionLabel}>From our menu</div>
      {items.map((item, i) => (
        <div key={i} className={styles.menuCard}>
          <div className={styles.menuRow}>
            <span className={styles.menuIcon}><UtensilsIcon size={16} /></span>
            <div className={styles.menuInfo}>
              <div className={styles.menuName}>{item.name}</div>
              <div className={styles.menuDesc}>{item.description}</div>
            </div>
            <div className={styles.menuPrice}>₹{item.price}</div>
          </div>
          <button className={styles.addBtn}>+ Add to order</button>
        </div>
      ))}
    </>
  )
}

/* ── Order Being Built ──────────────────────────────── */
function OrderBuildView({ items = [], total = 0 }) {
  return (
    <>
      <div className={styles.sectionLabel}>Your order</div>
      {items.map((item, i) => (
        <div key={i} className={styles.orderItem}>
          <span className={styles.orderIcon}><UtensilsIcon size={14} /></span>
          <span className={styles.orderName}>{item.name}</span>
          <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--dim)' }}>x{item.qty}</span>
          <span className={styles.orderPrice}>₹{item.price * item.qty}</span>
        </div>
      ))}
      <div className={styles.orderTotal}>
        <span>Total</span>
        <span className={styles.totalAmt}>₹ {total}</span>
      </div>
    </>
  )
}

/* ── Spa Slots ──────────────────────────────────────── */
function SpaView({ slots = [], date }) {
  return (
    <>
      <div className={styles.sectionLabel}>{date || 'Available slots'}</div>
      <div className={styles.spaSlots}>
        {slots.map((s, i) => (
          <div key={i} className={[
            styles.spaSlot,
            s.status === 'booked'   ? styles.booked   : '',
            s.status === 'selected' ? styles.selected : '',
          ].join(' ')}>
            {s.time}
          </div>
        ))}
      </div>
    </>
  )
}

/* ── Order Confirmed ────────────────────────────────── */
function OrderConfirmedView({ order }) {
  return (
    <div className={styles.confirmedBox}>
      <div className={styles.confirmedIcon}><CheckIcon /></div>
      <div className={styles.confirmedTitle}>Order Placed!</div>
      <div className={styles.confirmedSub}>Arriving in ~{order?.eta || '25'} mins</div>
      <div className={styles.confirmedId}>#{order?.id || 'ORD-4821'}</div>
    </div>
  )
}

/* ── Tracking ───────────────────────────────────────── */
function TrackingView({ status = 0, eta }) {
  const steps = ['Received', 'Preparing', 'On the way', 'Delivered']
  return (
    <>
      <div className={styles.sectionLabel}>Order tracking</div>
      <div className={styles.tracker}>
        {steps.map((step, i) => (
          <div key={i} className={styles.trackStep}>
            <div className={[styles.trackDot, i <= status ? styles.trackActive : ''].join(' ')} />
            {i < steps.length - 1 && (
              <div className={[styles.trackLine, i < status ? styles.trackActive : ''].join(' ')} />
            )}
            <div className={styles.trackLabel}>{step}</div>
          </div>
        ))}
      </div>
      {eta && <div className={styles.etaText}>ETA: ~{eta} mins</div>}
    </>
  )
}
