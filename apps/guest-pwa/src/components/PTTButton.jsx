/**
 * PTTButton — Tap-To-Talk button
 * Tap to start speaking, auto-stops on silence or 10s timeout.
 */
import React from 'react'
import styles from './PTTButton.module.css'

const MicIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="1" width="6" height="12" rx="3"/>
    <path d="M5 10a7 7 0 0014 0"/>
    <line x1="12" y1="19" x2="12" y2="23"/>
    <line x1="8" y1="23" x2="16" y2="23"/>
  </svg>
)

const SpeakerIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
    <path d="M19.07 4.93a10 10 0 010 14.14"/>
    <path d="M15.54 8.46a5 5 0 010 7.07"/>
  </svg>
)

export default function PTTButton({ aiState, onPressStart }) {
  const isListening  = aiState === 'listening'
  const isSpeaking   = aiState === 'speaking'
  const isConnecting = aiState === 'connecting'

  const label = isListening ? 'Listening...' : isSpeaking ? 'Speaking...' : isConnecting ? 'Connecting...' : 'Tap to Speak'

  return (
    <div className={styles.wrap}>
      <span className={styles.hint}>{label}</span>
      <button
        className={[
          styles.btn,
          isListening ? styles.listening : '',
          isSpeaking  ? styles.speaking  : '',
        ].join(' ')}
        onClick={(e) => { e.preventDefault(); onPressStart?.() }}
        onContextMenu={e => e.preventDefault()}
        disabled={isConnecting}
        aria-label="Tap to talk"
      >
        <span className={styles.icon}>
          {isSpeaking ? <SpeakerIcon /> : <MicIcon />}
        </span>
      </button>
    </div>
  )
}
