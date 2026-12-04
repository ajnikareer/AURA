/**
 * AvatarFrame — displays the AI concierge avatar with animated ring.
 *
 * In production:
 *   idle      → <img src={config.idlePhotoUrl} />
 *   listening → <img src={config.listeningPhotoUrl} />
 *   speaking  → <img src={config.speakingGifUrl} /> (looping GIF/WebM)
 *
 * For the hackathon demo we use the SVG placeholder below,
 * but the swap-in is a single src change.
 */
import React from 'react'
import styles from './AvatarFrame.module.css'

// Placeholder SVG avatars (replaced by real photos in production)
const AVATAR_PLACEHOLDERS = {
  mira: { bg: '#7C5CBF', label: 'M', skin: '#E8A878' },
  priya: { bg: '#1E6A5A', label: 'P', skin: '#C88050' },
  arjun: { bg: '#1A3060', label: 'A', skin: '#D09060' },
  leela: { bg: '#7A5020', label: 'L', skin: '#E8B888' },
}

export default function AvatarFrame({ config, aiState, size = 96 }) {
  const avatar     = AVATAR_PLACEHOLDERS[config.avatarId] || AVATAR_PLACEHOLDERS.mira
  const isSpeaking = aiState === 'speaking'
  const isListening = aiState === 'listening'

  const ringClass = [
    styles.ring,
    isSpeaking  ? styles.ringSpeaking  : '',
    isListening ? styles.ringListening : '',
    (!isSpeaking && !isListening) ? styles.ringIdle : '',
  ].join(' ')

  return (
    <div className={styles.wrap} style={{ width: size + 8, height: size + 8 }}>
      {/* Animated ring */}
      <div className={ringClass} style={{ width: size + 8, height: size + 8 }} />

      {/* Avatar image / placeholder */}
      <div className={`${styles.inner} ${isSpeaking ? styles.isSpeaking : ''}`}
           style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', zIndex: 2, border: '3px solid var(--bg)' }}>

        {/* If hotel has uploaded a real photo, show it */}
        {config.idlePhotoUrl ? (
          <img
            src={
              isSpeaking  && config.speakingGifUrl  ? config.speakingGifUrl :
              isListening && config.listeningPhotoUrl ? config.listeningPhotoUrl :
              config.idlePhotoUrl
            }
            alt={config.avatarName}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          /* SVG placeholder until hotel uploads photo */
          <PlaceholderAvatar avatar={avatar} size={size} isSpeaking={isSpeaking} />
        )}
      </div>
    </div>
  )
}

function PlaceholderAvatar({ avatar, size, isSpeaking }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="ph-bg" cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor={avatar.bg} stopOpacity=".9"/>
          <stop offset="100%" stopColor={avatar.bg} stopOpacity=".4"/>
        </radialGradient>
        <radialGradient id="ph-sk" cx="38%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#F5D8B8"/>
          <stop offset="60%" stopColor={avatar.skin}/>
          <stop offset="100%" stopColor={avatar.skin} stopOpacity=".8"/>
        </radialGradient>
        <linearGradient id="ph-hr" x1="30%" y1="0%" x2="70%" y2="100%">
          <stop offset="0%" stopColor="#4A2A10"/>
          <stop offset="100%" stopColor="#180E04"/>
        </linearGradient>
      </defs>
      {/* Background */}
      <circle cx="50" cy="50" r="50" fill="url(#ph-bg)"/>
      {/* Shoulders */}
      <ellipse cx="50" cy="98" rx="40" ry="22" fill={avatar.skin} opacity=".7"/>
      {/* Neck */}
      <rect x="43" y="72" width="14" height="16" rx="5" fill="url(#ph-sk)"/>
      {/* Hair back */}
      <ellipse cx="50" cy="36" rx="30" ry="30" fill="url(#ph-hr)"/>
      {/* Face */}
      <ellipse cx="50" cy="52" rx="24" ry="28" fill="url(#ph-sk)"/>
      {/* Hair front */}
      <path d="M20,40Q22,20 50,18Q78,20 80,40Q75,22 50,20Q25,22 20,40Z" fill="url(#ph-hr)"/>
      {/* Eyes */}
      <ellipse cx="40" cy="47" rx="6" ry="4" fill="white"/>
      <circle cx="40" cy="47" r="3" fill="#2A1408"/>
      <circle cx="38.5" cy="45.5" r="1" fill="white" opacity=".9"/>
      <ellipse cx="60" cy="47" rx="6" ry="4" fill="white"/>
      <circle cx="60" cy="47" r="3" fill="#2A1408"/>
      <circle cx="58.5" cy="45.5" r="1" fill="white" opacity=".9"/>
      {/* Eyebrows */}
      <path d="M34,43Q40,40 46,41" stroke="#2A1408" strokeWidth="2" fill="none" strokeLinecap="round"/>
      <path d="M54,41Q60,40 66,43" stroke="#2A1408" strokeWidth="2" fill="none" strokeLinecap="round"/>
      {/* Nose */}
      <path d="M48,52Q47,57 47,60" stroke={avatar.skin === '#E8A878' ? '#C88050' : '#A06030'} strokeWidth="1.2" fill="none" opacity=".4" strokeLinecap="round"/>
      <path d="M52,52Q53,57 53,60" stroke={avatar.skin === '#E8A878' ? '#C88050' : '#A06030'} strokeWidth="1.2" fill="none" opacity=".4" strokeLinecap="round"/>
      {/* Mouth — closed */}
      {!isSpeaking && (
        <path d="M42,65Q50,69 58,65Q50,70 42,65Z" fill="#B07050"/>
      )}
      {/* Mouth — open (speaking) */}
      {isSpeaking && (
        <g style={{ transformOrigin: '50px 65px', transformBox: 'fill-box', animation: 'jaw-drop 0.42s ease-in-out infinite alternate' }}>
          <path d="M42,63Q50,67 58,63Q52,69 50,70Q48,69 42,63Z" fill="#B07050"/>
          <ellipse cx="50" cy="67" rx="7" ry="4" fill="#2A0E06"/>
          <path d="M43,64Q50,68 57,64L56,68Q50,72 44,68Z" fill="#F0E8E0" opacity=".9"/>
        </g>
      )}
    </svg>
  )
}
