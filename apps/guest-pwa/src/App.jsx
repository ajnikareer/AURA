import React, { useState, useEffect, useCallback } from 'react'
import AvatarFrame from './components/AvatarFrame'
import PTTButton from './components/PTTButton'
import DynamicContentZone from './components/DynamicContentZone'
import { useGeminiLive } from './hooks/useGeminiLive'
import { useHotelConfig } from './hooks/useHotelConfig'
import styles from './App.module.css'

// In production: parse from URL params or QR code
// e.g. https://aura.app/?hotel=leela-palace&room=304
const urlParams  = new URLSearchParams(window.location.search)
const HOTEL_ID   = urlParams.get('hotel') || 'demo-hotel'
const ROOM_NUMBER = urlParams.get('room') || '101'

export default function App() {
  const { config, loading } = useHotelConfig(HOTEL_ID)
  const [dynamicContent, setDynamicContent] = useState({ type: 'topics' })
  const [lastTranscript, setLastTranscript]  = useState({ role: 'assistant', text: 'Namaste! How may I assist you today?' })
  const [showPicker, setShowPicker]          = useState(false)

  const handleTranscript = useCallback((data) => {
    setLastTranscript({ role: data.role, text: data.text })
  }, [])

  const handleDynamicContent = useCallback((content) => {
    setDynamicContent(content)
  }, [])

  const { state: aiState, connect, startListening, stopListening, sendText } = useGeminiLive({
    hotelId:          HOTEL_ID,
    roomNumber:       ROOM_NUMBER,
    onTranscript:     handleTranscript,
    onDynamicContent: handleDynamicContent,
    onStateChange:    (s) => console.log('[AURA] state:', s),
  })

  // Auto-connect and trigger AI greeting on mount
  useEffect(() => {
    if (!loading) {
      connect()
    }
  }, [loading, connect])

  // Suggestion chips — contextual based on content zone
  const chips = getChips(dynamicContent)

  if (loading) {
    return (
      <div className={styles.splash}>
        <div className={styles.splashLogo}>A</div>
        <div className={styles.splashText}>AURA</div>
      </div>
    )
  }

  return (
    <div className={styles.app}>
      {/* ── Status bar ─────────────────── */}
      <div className={styles.sbar}>
        <span>9:41</span>
        <span>◼◼◼ 94%</span>
      </div>

      {/* ── Hotel brand ────────────────── */}
      <div className={styles.brand}>
        {config.logoUrl
          ? <img src={config.logoUrl} alt={config.hotelName} className={styles.brandLogo} />
          : <span className={styles.brandName}>{config.hotelName.toUpperCase()}</span>
        }
        <div className={styles.roomTag}>Room {ROOM_NUMBER}</div>
      </div>

      {/* ── Avatar zone ────────────────── */}
      <div className={styles.avatarZone}>
        <AvatarFrame config={config} aiState={aiState} size={96} />
        <div className={styles.avatarStatus}>
          {aiState === 'speaking'   && <span className={styles.statusSpeaking}>🗣 {config.avatarName} is speaking</span>}
          {aiState === 'listening'  && <span className={styles.statusListening}>👂 Listening…</span>}
          {aiState === 'connecting' && <span className={styles.statusDim}>Connecting…</span>}
          {(aiState === 'ready' || aiState === 'idle') && <span className={styles.statusDim}>{config.avatarName} · tap to wake</span>}
        </div>
      </div>

      {/* ── AI transcript bubble ────────── */}
      <div className={styles.transcript}>
        <div className={styles.bubble}>
          {lastTranscript.role === 'user'
            ? <><span className={styles.youLabel}>You: </span>{lastTranscript.text}</>
            : lastTranscript.text
          }
          {aiState === 'speaking' && <span className={styles.speakDot}>●</span>}
        </div>
      </div>

      {/* ── Dynamic content zone ───────── */}
      <DynamicContentZone content={dynamicContent} />

      {/* ── Suggestion chips ───────────── */}
      <div className={styles.chips}>
        {chips.map((chip, i) => (
          <button
            key={i}
            className={[styles.chip, chip.type === 'primary' ? styles.chipPrimary : chip.type === 'gold' ? styles.chipGold : styles.chipSecondary].join(' ')}
            onClick={() => sendText(chip.text)}
          >
            {chip.text}
          </button>
        ))}
      </div>

      {/* ── PTT Button ─────────────────── */}
      <div className={styles.pttZone}>
        <PTTButton
          aiState={aiState}
          onPressStart={startListening}
          onPressEnd={stopListening}
        />
      </div>

      {/* ── Avatar picker (bottom sheet) ─ */}
      {showPicker && (
        <div className={styles.pickerOverlay} onClick={() => setShowPicker(false)}>
          <div className={styles.pickerSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.pickerHandle} />
            <div className={styles.pickerTitle}>Choose Concierge Avatar</div>
            <div className={styles.pickerGrid}>
              {['mira','priya','arjun','leela'].map(id => (
                <div key={id} className={`${styles.pickerItem} ${config.avatarId === id ? styles.pickerSelected : ''}`}>
                  <div className={styles.pickerAvFrame}>
                    <AvatarFrame config={{ ...config, avatarId: id }} aiState="idle" size={48} />
                  </div>
                  <div className={styles.pickerName}>{id.charAt(0).toUpperCase() + id.slice(1)}</div>
                </div>
              ))}
            </div>
            <button className={styles.pickerConfirm} onClick={() => setShowPicker(false)}>Confirm</button>
          </div>
        </div>
      )}
    </div>
  )
}

function getChips(content) {
  switch (content?.type) {
    case 'menu':
      return [
        { text: 'Add to order',   type: 'primary' },
        { text: 'Show full menu', type: 'secondary' },
        { text: 'Something else', type: 'secondary' },
      ]
    case 'order_build':
      return [
        { text: 'Yes, place order', type: 'primary' },
        { text: 'Add dessert',      type: 'secondary' },
        { text: 'Cancel',           type: 'secondary' },
      ]
    case 'spa_slots':
      return [
        { text: 'Book this slot', type: 'primary' },
        { text: 'See more times', type: 'secondary' },
      ]
    case 'order_confirmed':
    case 'tracking':
      return [
        { text: 'Track my order', type: 'primary' },
        { text: 'Order more',     type: 'secondary' },
      ]
    default:
      return [
        { text: "What's on the menu?", type: 'primary' },
        { text: 'Book a spa',          type: 'secondary' },
        { text: 'Late checkout?',       type: 'gold' },
      ]
  }
}
