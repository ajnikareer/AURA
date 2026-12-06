import React, { useState } from 'react'
import { doc, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'

export default function WelcomeScreen({ hotelName, roomNumber, hotelId, sessionKey, onSessionStart }) {
  const [name, setName]       = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [loading, setLoading]  = useState(false)
  const [error, setError]      = useState('')

  // Tomorrow's date as the minimum check-out date
  const tomorrow = (() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().slice(0, 10)
  })()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Please enter your name.')
      return
    }
    if (!checkOut) {
      setError('Please select your check-out date.')
      return
    }
    // Check-out must be today or later
    const today = new Date().toISOString().slice(0, 10)
    if (checkOut < today) {
      setError('Check-out date must be today or later.')
      return
    }

    // Generate sessionId
    const sessionId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2)

    setLoading(true)
    try {
      await setDoc(
        doc(db, 'hotels', hotelId, 'rooms', roomNumber, 'sessions', sessionId),
        {
          guest_name:     trimmedName,
          check_out:      checkOut,
          checked_in_at:  new Date().toISOString(),
          active:         true,
        }
      )

      const sessionData = { sessionId, guestName: trimmedName, checkOut }
      localStorage.setItem(sessionKey, JSON.stringify(sessionData))
      onSessionStart(sessionData)
    } catch (err) {
      console.error('[AURA] Session create failed:', err)
      setError('Could not start your session. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'linear-gradient(170deg, #EDE9FE 0%, #DDD6FE 45%, #F3E8FF 100%)',
      }}
    >
      <div
        style={{
          background: 'rgba(255,255,255,0.72)',
          border: '1px solid rgba(255,255,255,0.88)',
          borderRadius: 20,
          padding: 32,
          maxWidth: 360,
          width: '100%',
          margin: 'auto',
          backdropFilter: 'blur(8px)',
          boxShadow: '0 8px 32px rgba(124,58,237,.08)',
        }}
      >
        {/* Hotel name */}
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: 'var(--dim)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            marginBottom: 20,
            textAlign: 'center',
          }}
        >
          {hotelName}
        </div>

        {/* Avatar icon */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #7C3AED, #A855F7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 24,
              fontWeight: 700,
              color: '#fff',
              boxShadow: '0 6px 20px rgba(124,58,237,.3)',
            }}
          >
            A
          </div>
        </div>

        {/* Greeting */}
        <h1
          style={{
            fontSize: 16,
            fontWeight: 800,
            color: 'var(--text)',
            textAlign: 'center',
            marginBottom: 8,
            letterSpacing: '-0.3px',
          }}
        >
          Welcome to Room {roomNumber}
        </h1>

        {/* Subtext */}
        <p
          style={{
            fontSize: 12,
            color: 'var(--dim)',
            textAlign: 'center',
            marginBottom: 28,
          }}
        >
          Let us personalise your stay
        </p>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Name input */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="ws-name"
              style={{ fontSize: 11, fontWeight: 700, color: 'var(--dim)', letterSpacing: '0.04em', textTransform: 'uppercase' }}
            >
              Your name
            </label>
            <input
              id="ws-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              autoComplete="given-name"
              style={{
                background: 'var(--bg3)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                borderRadius: 10,
                padding: '10px 14px',
                width: '100%',
                fontSize: 13,
                outline: 'none',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Check-out date input */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="ws-checkout"
              style={{ fontSize: 11, fontWeight: 700, color: 'var(--dim)', letterSpacing: '0.04em', textTransform: 'uppercase' }}
            >
              Check-out date
            </label>
            <input
              id="ws-checkout"
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              min={tomorrow}
              style={{
                background: 'var(--bg3)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                borderRadius: 10,
                padding: '10px 14px',
                width: '100%',
                fontSize: 13,
                outline: 'none',
                fontFamily: 'inherit',
                colorScheme: 'dark light',
              }}
            />
          </div>

          {/* Inline error */}
          {error && (
            <div
              style={{
                fontSize: 12,
                color: '#EF4444',
                background: 'rgba(239,68,68,.08)',
                border: '1px solid rgba(239,68,68,.2)',
                borderRadius: 8,
                padding: '8px 12px',
              }}
            >
              {error}
            </div>
          )}

          {/* Submit button */}
          <button
            type="submit"
            disabled={loading}
            style={{
              background: loading ? '#6D28D9' : 'linear-gradient(135deg, #6D28D9, #9333EA)',
              color: '#fff',
              borderRadius: 12,
              padding: 14,
              fontWeight: 700,
              width: '100%',
              fontSize: 13,
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.8 : 1,
              fontFamily: 'inherit',
              transition: 'opacity 0.15s, background 0.15s',
              marginTop: 4,
              boxShadow: '0 4px 16px rgba(124,58,237,.25)',
            }}
          >
            {loading ? 'Starting...' : 'Begin My Stay'}
          </button>
        </form>
      </div>
    </div>
  )
}
