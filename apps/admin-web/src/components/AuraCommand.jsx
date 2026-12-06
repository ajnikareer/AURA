/**
 * AuraCommand — AURA Command AI panel (right sidebar).
 * Supports both text chat AND Gemini Live voice (PTT).
 *
 * Voice: PTT button → PCM audio → /ws/admin-voice → Gemini Live
 * Text:  Input box → /api/admin/chat → Gemini text
 */
import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useAuraCommand } from '../hooks/useAuraCommand'
import s from './AuraCommand.module.css'

const WS_URL   = import.meta.env.VITE_BACKEND_WS_URL  || 'ws://localhost:8000'
const HOTEL_ID = import.meta.env.VITE_HOTEL_ID         || 'demo-hotel'

const QUICK_ACTIONS = [
  'Morning briefing',
  'Show open tickets',
  "What's occupancy today?",
  'Any SLA breaches?',
]

// ── PCM Audio Player (Gemini 24kHz output) ────────────────────────────────────
class AudioPlayer {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext
    this.ctx     = new AC({ sampleRate: 24000 })
    this.queue   = []
    this.playing = false
  }
  async play(b64) {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const int16 = new Int16Array(bytes.buffer)
    const f32   = new Float32Array(int16.length)
    int16.forEach((v, i) => { f32[i] = v / 32768 })
    const buf = this.ctx.createBuffer(1, f32.length, 24000)
    buf.copyToChannel(f32, 0)
    this.queue.push(buf)
    if (!this.playing) this._drain()
  }
  _drain() {
    if (!this.queue.length) { this.playing = false; return }
    this.playing  = true
    const src     = this.ctx.createBufferSource()
    src.buffer    = this.queue.shift()
    src.connect(this.ctx.destination)
    src.onended   = () => this._drain()
    src.start()
  }
  stop() { this.queue = []; this.playing = false }
}

export default function AuraCommand({ hotelId }) {
  const { messages, loading, send, clear } = useAuraCommand(hotelId)
  const [input, setInput]       = useState('')
  const [voiceMode, setVoiceMode] = useState(false)   // voice panel open
  const [voiceState, setVoiceState] = useState('idle') // idle|connecting|ready|listening|speaking
  const [liveTranscript, setLiveTranscript] = useState([]) // voice-turn transcripts

  const bottomRef   = useRef(null)
  const wsRef       = useRef(null)
  const playerRef   = useRef(null)
  const streamRef   = useRef(null)
  const procRef     = useRef(null)
  const ctxRef      = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, liveTranscript])

  // ── Text submit ────────────────────────────────────────────────────────────
  const submit = (text) => {
    const msg = text || input.trim()
    if (!msg) return
    send(msg)
    setInput('')
  }

  // ── Voice: connect to /ws/admin-voice ─────────────────────────────────────
  const connectVoice = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    setVoiceState('connecting')
    if (!playerRef.current) playerRef.current = new AudioPlayer()

    const url = `${WS_URL}/ws/admin-voice?hotel_id=${HOTEL_ID}`
    const ws  = new WebSocket(url)
    wsRef.current = ws

    ws.onopen  = () => setVoiceState('ready')
    ws.onclose = () => { setVoiceState('idle'); wsRef.current = null }
    ws.onerror = () => setVoiceState('idle')

    ws.onmessage = async (ev) => {
      const data = JSON.parse(ev.data)
      switch (data.type) {
        case 'audio_chunk':
          await playerRef.current?.play(data.audio_b64)
          setVoiceState('speaking')
          break
        case 'audio_done':
          setVoiceState('ready')
          break
        case 'transcript':
          setLiveTranscript(prev => [...prev.slice(-20), { role: data.role, text: data.text }])
          // Mirror AI responses into the main text chat too
          if (data.role === 'assistant') send.__inject?.(data.text)
          break
        default: break
      }
    }
  }, [])

  const startListening = useCallback(async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      await connectVoice()
      return
    }
    if (voiceState === 'speaking') {
      playerRef.current?.stop()
      wsRef.current.send(JSON.stringify({ type: 'barge_in' }))
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true } })
      streamRef.current = stream
      const AC   = window.AudioContext || window.webkitAudioContext
      const ctx  = new AC({ sampleRate: 16000 })
      ctxRef.current = ctx
      const src  = ctx.createMediaStreamSource(stream)
      const proc = ctx.createScriptProcessor(4096, 1, 1)
      procRef.current = proc
      proc.onaudioprocess = (e) => {
        if (wsRef.current?.readyState !== WebSocket.OPEN) return
        const f32  = e.inputBuffer.getChannelData(0)
        const i16  = new Int16Array(f32.length)
        f32.forEach((v, i) => { i16[i] = Math.max(-1, Math.min(1, v)) * (v < 0 ? 0x8000 : 0x7FFF) })
        const b64  = btoa(String.fromCharCode(...new Uint8Array(i16.buffer)))
        wsRef.current.send(JSON.stringify({ type: 'audio_chunk', audio_b64: b64 }))
      }
      src.connect(proc)
      proc.connect(ctx.destination)
      setVoiceState('listening')
    } catch {
      setVoiceState('ready')
    }
  }, [voiceState, connectVoice])

  const stopListening = useCallback(() => {
    if (voiceState !== 'listening') return
    streamRef.current?.getTracks().forEach(t => t.stop())
    procRef.current?.disconnect()
    ctxRef.current?.close()
    wsRef.current?.send(JSON.stringify({ type: 'end_of_turn' }))
    setVoiceState('ready')
  }, [voiceState])

  // Open voice panel → auto-connect
  const toggleVoice = () => {
    const next = !voiceMode
    setVoiceMode(next)
    if (next) connectVoice()
    else {
      wsRef.current?.close()
      setVoiceState('idle')
    }
  }

  const pttLabel = voiceState === 'listening' ? 'Release' : voiceState === 'speaking' ? 'Speaking…' : voiceState === 'connecting' ? 'Connecting…' : 'Hold to speak'

  return (
    <div className={s.panel}>
      {/* Header */}
      <div className={s.header}>
        <div className={s.headerLeft}>
          <div className={s.dot} />
          <div>
            <div className={s.title}>AURA Command</div>
            <div className={s.subtitle}>AI Operations Assistant</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {/* Voice toggle */}
          <button
            className={s.clearBtn}
            onClick={toggleVoice}
            title={voiceMode ? 'Switch to text mode' : 'Switch to voice mode'}
            style={{ color: voiceMode ? 'var(--primary)' : 'var(--dim)', borderColor: voiceMode ? 'var(--primary)' : 'var(--border)' }}
          >{voiceMode ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>}</button>
          <button className={s.clearBtn} onClick={clear} title="Clear chat">↺</button>
        </div>
      </div>

      {/* ── Voice mode ────────────────────────────────────── */}
      {voiceMode ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 20px', gap: 16, overflow: 'hidden' }}>
          {/* Voice status ring */}
          <div style={{
            width: 72, height: 72, borderRadius: '50%',
            border: `2px solid ${voiceState === 'listening' ? 'var(--gold)' : voiceState === 'speaking' ? 'var(--primary)' : 'var(--border)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28,
            background: voiceState === 'listening' ? 'rgba(var(--gold-rgb),.08)' : 'var(--bg3)',
            transition: 'all .3s',
            boxShadow: voiceState === 'speaking' ? '0 0 24px rgba(13,148,136,.25)' : voiceState === 'listening' ? '0 0 24px rgba(180,83,9,.25)' : 'none',
          }}>
            {voiceState === 'listening' ? <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg> : voiceState === 'speaking' ? <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 010 14.14"/><path d="M15.54 8.46a5 5 0 010 7.07"/></svg> : <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>}
          </div>

          {/* PTT button */}
          <button
            onPointerDown={e => { e.preventDefault(); startListening() }}
            onPointerUp={e => { e.preventDefault(); stopListening() }}
            onPointerLeave={e => { e.preventDefault(); stopListening() }}
            onContextMenu={e => e.preventDefault()}
            style={{
              padding: '10px 24px', borderRadius: 24,
              background: voiceState === 'listening' ? 'var(--gold)' : 'var(--bg3)',
              border: `1px solid ${voiceState === 'listening' ? 'var(--gold)' : 'var(--border)'}`,
              color: voiceState === 'listening' ? '#fff' : 'var(--dim)',
              fontSize: 12, fontWeight: 700, cursor: 'pointer',
              transition: 'all .2s', userSelect: 'none',
            }}
          >{pttLabel}</button>

          {/* Live transcript scroll */}
          <div style={{ width: '100%', flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {liveTranscript.map((t, i) => (
              <div key={i} style={{
                fontSize: 11, padding: '6px 10px', borderRadius: 8,
                background: t.role === 'user' ? 'rgba(13,148,136,.08)' : 'var(--bg3)',
                border: '1px solid var(--border)', color: 'var(--text)', lineHeight: 1.5,
                alignSelf: t.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '90%',
              }}>
                {t.role === 'user' && <span style={{ color: 'var(--gold)', fontWeight: 700, marginRight: 4 }}>You:</span>}
                {t.text}
              </div>
            ))}
          </div>

          {/* Text fallback input */}
          <div style={{ display: 'flex', gap: 6, width: '100%', paddingBottom: 8 }}>
            <input
              className={s.input}
              placeholder="Or type a command…"
              onKeyDown={e => {
                if (e.key === 'Enter' && e.target.value.trim()) {
                  wsRef.current?.send(JSON.stringify({ type: 'text_message', text: e.target.value }))
                  e.target.value = ''
                }
              }}
              style={{ fontSize: 11 }}
            />
          </div>
        </div>
      ) : (
        /* ── Text mode ──────────────────────────────────── */
        <>
          <div className={s.messages}>
            {messages.map((m, i) => (
              <div key={i} className={`${s.msg} ${m.role === 'user' ? s.userMsg : s.aiMsg}`}>
                {m.role === 'assistant' && <div className={s.aiAvatar}>A</div>}
                <div className={`${s.bubble} ${m.error ? s.errorBubble : ''}`}>
                  {m.text}
                  {m.action && <div className={s.actionTag}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{display:'inline',verticalAlign:'middle',marginRight:4}}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>{formatAction(m.action)}</div>}
                </div>
              </div>
            ))}
            {loading && (
              <div className={`${s.msg} ${s.aiMsg}`}>
                <div className={s.aiAvatar}>A</div>
                <div className={`${s.bubble} ${s.loadingBubble}`}>
                  <span className={s.dot1} /><span className={s.dot2} /><span className={s.dot3} />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className={s.quickActions}>
            {QUICK_ACTIONS.map(q => (
              <button key={q} className={s.quickBtn} onClick={() => submit(q)}>{q}</button>
            ))}
          </div>

          <div className={s.inputRow}>
            <input
              className={s.input}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && submit()}
              placeholder="Ask AURA anything…"
              disabled={loading}
            />
            <button className={s.sendBtn} onClick={() => submit()} disabled={loading || !input.trim()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function formatAction(action) {
  const map = {
    get_property_snapshot: 'Fetched property snapshot',
    get_active_tickets:    'Loaded tickets',
    check_in_guest:        'Guest checked in',
    check_out_guest:       'Guest checked out',
    toggle_menu_item:      'Menu item updated',
    broadcast_to_staff:    'Staff broadcast sent',
    get_analytics:         'Analytics loaded',
    create_promotion:      'Promotion created',
    get_shift_summary:     'Shift summary loaded',
    reassign_ticket:       'Ticket reassigned',
    get_tickets:           'Tickets loaded',
    update_ticket:         'Ticket updated',
    get_active_orders:     'Orders loaded',
    send_staff_alert:      'Staff alerted',
    generate_report:       'Report generated',
  }
  return map[action] || action
}
