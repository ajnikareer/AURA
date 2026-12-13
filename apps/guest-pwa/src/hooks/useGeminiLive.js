/**
 * useGeminiLive — Pure 1-Hop Full-Duplex Gemini Live Hook
 *
 * Clean, zero-timer duplex flow:
 *  - Continuous 16kHz PCM16 streaming (downsampled cleanly from 44.1kHz/48kHz)
 *    with browser echoCancellation + noiseSuppression + autoGainControl.
 *  - No artificial 8s timeout or client RMS speech clipping — Gemini Live's native
 *    server-side VAD detects speech start, end-of-turn, and barge-in directly.
 *  - While Mira speaks on phone loudspeaker, soft speaker bleed (rms <= 0.045)
 *    is zeroed so Mira never echoes herself, while normal voice interrupts cleanly.
 */
import { useState, useRef, useCallback, useEffect } from 'react'

const WS_URL  = import.meta.env.VITE_BACKEND_WS_URL  || 'ws://localhost:8000'
const API_URL = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8000'

const SILENCE_B64 = (() => {
  const zeros = new Uint8Array(1024)
  let bin = ''
  for (let i = 0; i < zeros.length; i++) bin += String.fromCharCode(zeros[i])
  return btoa(bin)
})()

const WORKLET_CODE = `
class AuraMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(512);
    this._idx = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this._buf[this._idx++] = input[i];
      if (this._idx >= this._buf.length) {
        this.port.postMessage(this._buf);
        this._buf = new Float32Array(512);
        this._idx = 0;
      }
    }
    return true;
  }
}
registerProcessor('aura-mic-processor', AuraMicProcessor);
`

function downsampleTo16k(buffer, inputRate) {
  if (!inputRate || inputRate === 16000) return buffer
  const ratio = inputRate / 16000
  const newLen = Math.max(1, Math.round(buffer.length / ratio))
  const out = new Float32Array(newLen)
  for (let i = 0; i < newLen; i++) {
    const pos = i * ratio
    const idx = Math.floor(pos)
    const frac = pos - idx
    const s0 = buffer[idx] || 0
    const s1 = buffer[Math.min(idx + 1, buffer.length - 1)] || s0
    out[i] = s0 + (s1 - s0) * frac
  }
  return out
}

export function useGeminiLive({
  hotelId,
  roomToken,
  roomNumber,
  sessionId,
  guestName,
  initialMessages = [],
  onTranscript,
  onDynamicContent,
  onStateChange,
  onLatency,
}) {
  const [state, setState]           = useState('idle')       // idle | connecting | ready | listening | speaking | thinking | error
  const [transcript, setTranscript] = useState([])
  const [latency, setLatency]       = useState(null)
  const [authMode, setAuthMode]     = useState(roomToken ? 'jwt' : 'demo')
  const [isMuted, setIsMuted]       = useState(false)

  const wsRef           = useRef(null)
  const modeRef         = useRef('direct')
  const directReadyRef  = useRef(false)
  const hasGreetedRef   = useRef(initialMessages.some(m => m.role === 'mira'))
  const pendingGreetRef = useRef(false)
  const unmountedRef    = useRef(false)
  const reconnectRef    = useRef(null)
  const mediaStreamRef  = useRef(null)
  const audioCtxRef     = useRef(null)
  const inputRateRef    = useRef(16000)
  const processorRef    = useRef(null)
  const playerRef       = useRef(null)
  const micActiveRef    = useRef(false)
  const mutedRef        = useRef(false)
  const stateRef        = useRef('idle')
  const turnEpochRef    = useRef(0)
  const initialMsgsRef  = useRef(initialMessages)

  // Latency refs
  const t0Ref           = useRef(null)
  const activeTurnRef   = useRef(null)
  const firstChunkRef   = useRef(false)
  const isSpeakingRef   = useRef(false)
  const lastSpeechAtRef    = useRef(0)
  const silenceTimerRef    = useRef(null)
  const lastPlaybackEndRef = useRef(0)

  const updateState = useCallback((s) => {
    stateRef.current = s
    setState(s)
    onStateChange?.(s)
  }, [onStateChange])

  // ── Gapless 24kHz WebAudio Player with instant <1ms barge-in kill ─────────
  const createPlayer = () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    const ctx = new AudioContext({ sampleRate: 24000 })
    const activeSources = new Set()
    let nextPlayTime = 0

    const play = (b64) => {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {})
      }
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
      const int16 = new Int16Array(bytes.buffer)
      const f32   = new Float32Array(int16.length)
      for (let i = 0; i < int16.length; i++) f32[i] = int16[i] / 32768

      const buf = ctx.createBuffer(1, f32.length, 24000)
      buf.copyToChannel(f32, 0)

      const source = ctx.createBufferSource()
      source.buffer = buf
      source.connect(ctx.destination)

      const now = ctx.currentTime
      const startAt = Math.max(now + 0.01, nextPlayTime)
      nextPlayTime = startAt + buf.duration
      lastPlaybackEndRef.current = performance.now() + (startAt - now + buf.duration) * 1000

      activeSources.add(source)
      source.onended = () => {
        activeSources.delete(source)
        if (activeSources.size === 0) nextPlayTime = 0
      }
      source.start(startAt)
    }

    const stop = () => {
      for (const src of activeSources) {
        try { src.stop() } catch {}
        try { src.disconnect() } catch {}
      }
      activeSources.clear()
      nextPlayTime = 0
      lastPlaybackEndRef.current = 0
    }

    return { play, stop, ctx }
  }

  const addTranscript = (role, text, partial = false) => {
    if (!text) return
    setTranscript(prev => {
      if (partial && prev.length > 0 && prev[prev.length - 1].role === role && prev[prev.length - 1].partial) {
        const updated = [...prev]
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          text: updated[updated.length - 1].text + text,
          ts: Date.now(),
        }
        return updated
      }
      return [...prev.slice(-40), { role, text, partial, ts: Date.now() }]
    })
  }

  const recordFirstAudioChunk = useCallback((modelMs = null, turnId = null, wsProxy = null) => {
    if (firstChunkRef.current) return
    const t3 = performance.now()
    firstChunkRef.current = true
    if (t0Ref.current) {
      const ttfb = Math.max(1, Math.round(t3 - t0Ref.current))
      t0Ref.current = null
      if (ttfb > 10000) return
      const tid  = turnId || activeTurnRef.current || `t-${Date.now().toString(36)}`
      const lat  = { ttfb_ms: ttfb, model_ms: modelMs, turn_id: tid }
      setLatency(lat)
      onLatency?.(lat)
      if (wsProxy && wsProxy.readyState === WebSocket.OPEN) {
        wsProxy.send(JSON.stringify({ type: 'latency_ack', turn_id: tid, t3_ms: t3 }))
      }
    }
  }, [onLatency])

  const sendDirectSessionInit = useCallback((ws) => {
    const prior = (initialMsgsRef.current || []).filter(m => (m.role === 'user' || m.role === 'mira') && m.text)
    if (prior.length > 0) {
      const turns = prior.slice(-8).map(m => ({
        role: m.role === 'mira' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }))
      ws.send(JSON.stringify({
        clientContent: { turns, turnComplete: false },
      }))
      hasGreetedRef.current = true
      pendingGreetRef.current = false
      return
    }

    if (!hasGreetedRef.current) {
      if (playerRef.current?.ctx?.state === 'running' && micActiveRef.current) {
        hasGreetedRef.current = true
        pendingGreetRef.current = false
        ws.send(JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text: '[SESSION_START]' }] }],
            turnComplete: true,
          },
        }))
      } else {
        pendingGreetRef.current = true
      }
    }
  }, [])

  const handleDirectToolCall = useCallback(async (ws, fcs, boundEpoch) => {
    let functionResponses = null
    try {
      const toolRes = await fetch(`${API_URL}/api/guest/tool`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          hotel_id:       hotelId,
          room:           roomNumber,
          token:          roomToken,
          session_id:     sessionId,
          guest_name:     guestName,
          function_calls: fcs,
        }),
      })
      if (!toolRes.ok) throw new Error(`Tool HTTP ${toolRes.status}`)
      const toolData = await toolRes.json()
      for (const dc of toolData.dynamic_contents || []) {
        onDynamicContent?.(dc)
      }
      if (turnEpochRef.current !== boundEpoch) {
        functionResponses = fcs.map(fc => ({
          id: fc.id,
          name: fc.name,
          response: { cancelled: true, reason: 'Guest interrupted' },
        }))
      } else {
        functionResponses = toolData.function_responses || []
      }
    } catch (err) {
      console.error('[AURA Tool REST Error]', err)
      functionResponses = fcs.map(fc => ({
        id: fc.id,
        name: fc.name,
        response: { error: err.message || 'Tool execution failed' },
      }))
    } finally {
      if (ws.readyState === WebSocket.OPEN && functionResponses) {
        ws.send(JSON.stringify({ toolResponse: { functionResponses } }))
      }
      // Return to listening cleanly if this was a silent background tool
      if (stateRef.current === 'thinking') {
        updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
      }
    }
  }, [hotelId, roomNumber, roomToken, sessionId, guestName, onDynamicContent, updateState])

  // ── Fallback: FastAPI /ws/guest proxy ─────────────────────────────────────
  const connectProxy = useCallback(() => {
    if (unmountedRef.current) return
    modeRef.current = 'proxy'
    const params = new URLSearchParams({ hotel_id: hotelId })
    if (roomToken) params.set('token', roomToken)
    else params.set('room', roomNumber || '101')
    if (sessionId) params.set('session_id', sessionId)
    if (guestName) params.set('guest_name', guestName)

    const ws = new WebSocket(`${WS_URL}/ws/guest?${params}`)
    wsRef.current = ws

    ws.onopen = () => {
      updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
      ws.send(JSON.stringify({ type: 'session_config', hotel_id: hotelId }))
    }

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      switch (data.type) {
        case 'session_ready':
          if (data.auth_mode) setAuthMode(data.auth_mode)
          break
        case 'audio_chunk':
          recordFirstAudioChunk(data.model_latency_ms || null, data.turn_id, ws)
          playerRef.current?.play(data.audio_b64)
          updateState('speaking')
          break
        case 'audio_done':
          firstChunkRef.current = false
          updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
          break
        case 'turn_start':
          activeTurnRef.current = data.turn_id
          firstChunkRef.current = false
          break
        case 'interrupted':
        case 'barge_in_ack':
          playerRef.current?.stop()
          firstChunkRef.current = false
          if (data.turn_id) activeTurnRef.current = data.turn_id
          updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
          break
        case 'transcript':
          addTranscript(data.role, data.text, Boolean(data.partial))
          onTranscript?.(data)
          break
        case 'dynamic_content':
          onDynamicContent?.(data.content)
          break
        case 'error':
          addTranscript('error', data.message)
          break
        default:
          break
      }
    }

    ws.onclose = () => {
      updateState('idle')
      if (!unmountedRef.current) {
        reconnectRef.current = setTimeout(() => connect(), 1500)
      }
    }
    ws.onerror = () => updateState('error')
  }, [hotelId, roomToken, roomNumber, sessionId, guestName, updateState, onTranscript, onDynamicContent, recordFirstAudioChunk]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Primary: 1-hop Direct Browser → Gemini Live Edge via Ephemeral Token ──
  const connect = useCallback(async () => {
    if (unmountedRef.current) return
    if (wsRef.current?.readyState === WebSocket.OPEN ||
        wsRef.current?.readyState === WebSocket.CONNECTING) return

    if (reconnectRef.current) {
      clearTimeout(reconnectRef.current)
      reconnectRef.current = null
    }

    updateState('connecting')
    if (!playerRef.current) playerRef.current = createPlayer()

    try {
      const res = await fetch(`${API_URL}/api/guest/live-token`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          hotel_id:   hotelId,
          room:       roomNumber,
          token:      roomToken,
          session_id: sessionId,
          guest_name: guestName,
        }),
      })
      if (!res.ok) throw new Error(`live-token ${res.status}`)
      const tok = await res.json()
      if (!tok?.ws_url) throw new Error('Missing ws_url')

      modeRef.current = 'direct'
      directReadyRef.current = false
      if (tok.auth_mode) setAuthMode(tok.auth_mode)

      const ws = new WebSocket(tok.ws_url)
      wsRef.current = ws

      ws.onopen = () => {
        ws.send(JSON.stringify({ setup: { model: tok.model } }))
      }

      ws.onmessage = (event) => {
        const handleMsg = (raw) => {
          const msg = JSON.parse(raw)

          if (msg.setupComplete) {
            directReadyRef.current = true
            updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
            sendDirectSessionInit(ws)
            return
          }

          const sc = msg.serverContent
          if (sc) {
            if (sc.interrupted) {
              turnEpochRef.current += 1
              playerRef.current?.stop()
              firstChunkRef.current = false
              updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
            }
            if (sc.inputTranscription?.text) {
              const t = sc.inputTranscription.text
              addTranscript('user', t, true)
              onTranscript?.({ role: 'user', text: t, partial: true })
            }
            if (sc.outputTranscription?.text) {
              const t = sc.outputTranscription.text
              addTranscript('assistant', t, true)
              onTranscript?.({ role: 'assistant', text: t, partial: true })
            }
            if (sc.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.inlineData?.data) {
                  recordFirstAudioChunk(null, null, null)
                  playerRef.current?.play(part.inlineData.data)
                  updateState('speaking')
                } else if (part.text && !part.thought) {
                  addTranscript('assistant', part.text, false)
                  onTranscript?.({ role: 'assistant', text: part.text, partial: false })
                }
              }
            }
            if (sc.turnComplete) {
              firstChunkRef.current = false
              updateState(micActiveRef.current && !mutedRef.current ? 'listening' : 'ready')
            }
          }

          if (msg.toolCall?.functionCalls?.length) {
            updateState('thinking')
            handleDirectToolCall(ws, msg.toolCall.functionCalls, turnEpochRef.current)
          }
        }

        if (typeof event.data === 'string') {
          handleMsg(event.data)
        } else {
          event.data.text().then(handleMsg).catch(() => {})
        }
      }

      ws.onerror = () => {
        if (!directReadyRef.current) {
          console.warn('[AURA] Direct edge WS failed before setupComplete; falling back to /ws/guest proxy')
          try { ws.close() } catch {}
          connectProxy()
        } else {
          updateState('error')
        }
      }

      ws.onclose = () => {
        if (!directReadyRef.current) {
          connectProxy()
          return
        }
        directReadyRef.current = false
        updateState('idle')
        if (!unmountedRef.current) {
          reconnectRef.current = setTimeout(() => connect(), 1200)
        }
      }
    } catch (err) {
      console.warn('[AURA] Ephemeral token unavailable, falling back to /ws/guest proxy:', err.message)
      connectProxy()
    }
  }, [hotelId, roomToken, roomNumber, sessionId, guestName, updateState, onTranscript, recordFirstAudioChunk, handleDirectToolCall, connectProxy, sendDirectSessionInit])

  useEffect(() => {
    unmountedRef.current = false
    connect()
    return () => {
      unmountedRef.current = true
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const float32ToPCM16 = (float32Array) => {
    const int16 = new Int16Array(float32Array.length)
    for (let i = 0; i < float32Array.length; i++) {
      const s  = Math.max(-1, Math.min(1, float32Array[i]))
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
    }
    return int16
  }

  // ── Pure continuous 16kHz PCM stream (zero client speech clipping) ─────────
  const handleMicFrame = useCallback((rawFloat) => {
    if (mutedRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    if (modeRef.current === 'direct' && !directReadyRef.current) return

    const pcmFloat = downsampleTo16k(rawFloat, inputRateRef.current)

    let sum = 0
    for (let i = 0; i < pcmFloat.length; i++) sum += pcmFloat[i] * pcmFloat[i]
    const rms = Math.sqrt(sum / pcmFloat.length)

    // Track speech end solely for TTFB telemetry (ignore speaker bleed while Mira speaks)
    const now = performance.now()
    if (stateRef.current !== 'speaking' && rms > 0.018) {
      t0Ref.current = null
      isSpeakingRef.current = true
      lastSpeechAtRef.current = now
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current)
        silenceTimerRef.current = null
      }
    } else if (isSpeakingRef.current && !silenceTimerRef.current) {
      silenceTimerRef.current = setTimeout(() => {
        isSpeakingRef.current = false
        silenceTimerRef.current = null
        if (stateRef.current !== 'speaking') {
          t0Ref.current = performance.now()
          firstChunkRef.current = false
        }
      }, 220)
    }

    // Only zero out soft speakerphone bleed while Mira is actively speaking;
    // when listening, stream 100% of raw mic audio so voice barge-in works naturally
    let b64
    if (stateRef.current === 'speaking' && rms <= 0.05) {
      b64 = SILENCE_B64
    } else {
      const pcm16 = float32ToPCM16(pcmFloat)
      const bytes = new Uint8Array(pcm16.buffer)
      let binary  = ''
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
      b64 = btoa(binary)
    }

    if (modeRef.current === 'direct') {
      wsRef.current.send(JSON.stringify({
        realtimeInput: {
          audio: { mimeType: 'audio/pcm;rate=16000', data: b64 },
        },
      }))
    } else {
      wsRef.current.send(JSON.stringify({ type: 'audio_chunk', audio_b64: b64 }))
    }
  }, [])

  // ── Start continuous full-duplex listening ────────────────────────────────
  const startListening = useCallback(async () => {
    if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED || wsRef.current.readyState === WebSocket.CLOSING) {
      connect()
    }

    if (playerRef.current?.ctx?.state === 'suspended') {
      try { await playerRef.current.ctx.resume() } catch {}
    }

    const triggerPendingGreet = () => {
      if (pendingGreetRef.current && !hasGreetedRef.current && directReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        hasGreetedRef.current = true
        pendingGreetRef.current = false
        wsRef.current.send(JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text: '[SESSION_START]' }] }],
            turnComplete: true,
          },
        }))
      }
    }

    if (micActiveRef.current && stateRef.current === 'speaking') {
      turnEpochRef.current += 1
      playerRef.current?.stop()
      if (modeRef.current === 'proxy') {
        wsRef.current?.send(JSON.stringify({ type: 'barge_in' }))
      }
    }

    if (micActiveRef.current) {
      if (mutedRef.current) {
        mutedRef.current = false
        setIsMuted(false)
        updateState('listening')
      }
      return true
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount:     1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl:  true,
        },
      })
      mediaStreamRef.current = stream

      const AudioContext = window.AudioContext || window.webkitAudioContext
      const audioCtx = new AudioContext({ sampleRate: 16000 })
      audioCtxRef.current = audioCtx
      inputRateRef.current = audioCtx.sampleRate || 16000

      const source = audioCtx.createMediaStreamSource(stream)

      let workletAttached = false
      if (audioCtx.audioWorklet) {
        try {
          const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' })
          const url  = URL.createObjectURL(blob)
          await audioCtx.audioWorklet.addModule(url)
          URL.revokeObjectURL(url)
          const node = new AudioWorkletNode(audioCtx, 'aura-mic-processor')
          node.port.onmessage = (e) => handleMicFrame(e.data)
          const silentGain = audioCtx.createGain()
          silentGain.gain.value = 0
          source.connect(node)
          node.connect(silentGain)
          silentGain.connect(audioCtx.destination)
          processorRef.current = node
          workletAttached = true
        } catch {
          workletAttached = false
        }
      }

      if (!workletAttached) {
        const processor = audioCtx.createScriptProcessor(512, 1, 1)
        processorRef.current = processor
        processor.onaudioprocess = (e) => handleMicFrame(e.inputBuffer.getChannelData(0))
        const silentGain = audioCtx.createGain()
        silentGain.gain.value = 0
        source.connect(processor)
        processor.connect(silentGain)
        silentGain.connect(audioCtx.destination)
      }

      micActiveRef.current = true
      mutedRef.current = false
      setIsMuted(false)
      if (modeRef.current === 'proxy' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'start_listening' }))
      }
      if (stateRef.current !== 'speaking') {
        updateState('listening')
      }
      // Wait 250ms after getUserMedia so Android audio-route switch finishes before greeting plays
      setTimeout(triggerPendingGreet, 250)
      return true
    } catch (err) {
      console.error('Mic error:', err)
      return false
    }
  }, [connect, handleMicFrame, updateState])

  const stopListening = useCallback(() => {
    if (!micActiveRef.current) return
    micActiveRef.current = false
    isSpeakingRef.current = false
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
    t0Ref.current = performance.now()
    firstChunkRef.current = false

    mediaStreamRef.current?.getTracks().forEach(t => t.stop())
    try { processorRef.current?.disconnect() } catch {}
    try { audioCtxRef.current?.close() } catch {}
    mediaStreamRef.current = null
    processorRef.current = null
    audioCtxRef.current = null

    if (modeRef.current === 'proxy') {
      wsRef.current?.send(JSON.stringify({ type: 'stop_listening', t0_ms: t0Ref.current }))
    }
    updateState('ready')
  }, [updateState])

  const toggleMute = useCallback(() => {
    if (!micActiveRef.current) {
      startListening()
      return
    }
    // Tapping Mira Orb while she is speaking triggers instant <1ms barge-in and stays listening
    if (stateRef.current === 'speaking') {
      turnEpochRef.current += 1
      playerRef.current?.stop()
      mutedRef.current = false
      setIsMuted(false)
      if (modeRef.current === 'proxy') {
        wsRef.current?.send(JSON.stringify({ type: 'barge_in' }))
      }
      updateState('listening')
      return
    }
    const next = !mutedRef.current
    mutedRef.current = next
    setIsMuted(next)
    updateState(next ? 'ready' : 'listening')
  }, [startListening, updateState])

  const sendText = useCallback((text) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    if (playerRef.current?.ctx?.state === 'suspended') {
      playerRef.current.ctx.resume().catch(() => {})
    }
    if (stateRef.current === 'speaking') {
      turnEpochRef.current += 1
      playerRef.current?.stop()
      if (modeRef.current === 'proxy') {
        wsRef.current.send(JSON.stringify({ type: 'barge_in' }))
      }
    }
    t0Ref.current = performance.now()
    firstChunkRef.current = false
    addTranscript('user', text, false)

    if (modeRef.current === 'direct') {
      wsRef.current.send(JSON.stringify({
        clientContent: {
          turns: [{ role: 'user', parts: [{ text }] }],
          turnComplete: true,
        },
      }))
    } else {
      wsRef.current.send(JSON.stringify({ type: 'text_message', text }))
    }
  }, [])

  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
      wsRef.current?.close()
      mediaStreamRef.current?.getTracks().forEach(t => t.stop())
      try { audioCtxRef.current?.close() } catch {}
      playerRef.current?.stop()
    }
  }, [])

  return {
    state,
    transcript,
    latency,
    authMode,
    isMuted,
    connect,
    startListening,
    stopListening,
    toggleMute,
    sendText,
  }
}
