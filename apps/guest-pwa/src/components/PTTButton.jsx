/**
 * PTTButton — Push-To-Talk button
 * Hold to speak, release to send.
 */
import React from 'react'
import styles from './PTTButton.module.css'

export default function PTTButton({ aiState, onPressStart, onPressEnd }) {
  const isListening = aiState === 'listening'
  const isSpeaking  = aiState === 'speaking'
  const isConnecting = aiState === 'connecting'

  const label = isListening ? 'Release' : isSpeaking ? 'Speaking…' : isConnecting ? 'Connecting…' : 'Hold to Speak'
  const icon  = isListening ? '🎤' : isSpeaking ? '🔊' : '🎤'

  const handlePointerDown = (e) => {
    e.preventDefault()
    onPressStart?.()
  }
  const handlePointerUp = (e) => {
    e.preventDefault()
    onPressEnd?.()
  }

  return (
    <div className={styles.wrap}>
      <span className={styles.hint}>{label}</span>
      <button
        className={[
          styles.btn,
          isListening ? styles.listening : '',
          isSpeaking  ? styles.speaking  : '',
        ].join(' ')}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onContextMenu={e => e.preventDefault()}
        disabled={isConnecting}
        aria-label="Push to talk"
      >
        <span className={styles.icon}>{icon}</span>
      </button>
    </div>
  )
}
