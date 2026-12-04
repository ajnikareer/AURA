/**
 * useGeminiLive — WebSocket hook for Gemini 2.5 Flash Live
 *
 * Connects to our FastAPI backend which proxies the Gemini Live API.
 * Handles: audio capture → send → receive audio back → play
 *
 * States: idle | connecting | ready | listening | speaking | error
 */
import { useState, useRef, useCallback, useEffect } from 'react'

const WS_URL = import.meta.env.VITE_BACKEND_WS_URL || 'ws://localhost:8000'

export function useGeminiLive({ hotelId, roomNumber, onTranscript, onDynamicContent, onStateChange }) {
  const [state, setState]       = useState('idle')   // idle|connecting|ready|listening|speaking|error
  const [transcript, setTranscript] = useState([])   // [{role, text, ts}]

  const wsRef         = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioCtxRef   = useRef(null)
  const processorRef  = useRef(null)
  const audioQueueRef = useRef([])
  const isPlayingRef  = useRef(false)

  const updateState = useCallback((s) => {
    setState(s)
    onStateChange?.(s)
  }, [onStateChange])

  // ── Connect to backend WebSocket ──────────────────────────────
  const connect = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    updateState('connecting')

    const url = `${WS_URL}/ws/guest?hotel_id=${hotelId}&room=${roomNumber}`
    const ws  = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      updateState('ready')
      // Send session config
      ws.send(JSON.stringify({
        type: 'session_config',
        hotel_id: hotelId,
        room_number: roomNumber,
      }))
    }

    ws.onmessage = async (event) => {
      const data = JSON.parse(event.data)

      switch (data.type) {
        case 'greeting':
          // AI sends first greeting on connect
          addTranscript('assistant', data.text)
          if (data.audio_b64) await playAudioB64(data.audio_b64)
          onDynamicContent?.({ type: 'topics' })
          break

        case 'transcript':
          addTranscript(data.role, data.text)
          onTranscript?.(data)
          break

        case 'audio_chunk':
          // Queue audio for smooth playback
          audioQueueRef.current.push(data.audio_b64)
          if (!isPlayingRef.current) drainAudioQueue()
          updateState('speaking')
          break

        case 'audio_done':
          // AI finished speaking
          updateState('ready')
          break

        case 'dynamic_content':
          // Backend tells us what to show in content zone
          onDynamicContent?.(data.content)
          break

        case 'error':
          console.error('Gemini Live error:', data.message)
          updateState('error')
          break
      }
    }

    ws.onclose = () => updateState('idle')
    ws.onerror = () => updateState('error')
  }, [hotelId, roomNumber, updateState, onTranscript, onDynamicContent])

  // ── Start listening (PTT press) ───────────────────────────────
  const startListening = useCallback(async () => {
    if (state !== 'ready' && state !== 'speaking') return
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      await connect()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true }
      })
      mediaStreamRef.current = stream

      const audioCtx  = new AudioContext({ sampleRate: 16000 })
      audioCtxRef.current = audioCtx
      const source    = audioCtx.createMediaStreamSource(stream)
      const processor = audioCtx.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      processor.onaudioprocess = (e) => {
        if (wsRef.current?.readyState !== WebSocket.OPEN) return
        const pcm16 = float32ToPCM16(e.inputBuffer.getChannelData(0))
        const b64   = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)))
        wsRef.current.send(JSON.stringify({ type: 'audio_chunk', audio_b64: b64 }))
      }

      source.connect(processor)
      processor.connect(audioCtx.destination)

      wsRef.current.send(JSON.stringify({ type: 'start_listening' }))
      updateState('listening')
    } catch (err) {
      console.error('Mic access denied:', err)
      updateState('error')
    }
  }, [state, connect, updateState])

  // ── Stop listening (PTT release) ──────────────────────────────
  const stopListening = useCallback(() => {
    if (state !== 'listening') return

    // Stop mic
    mediaStreamRef.current?.getTracks().forEach(t => t.stop())
    processorRef.current?.disconnect()
    audioCtxRef.current?.close()

    wsRef.current?.send(JSON.stringify({ type: 'stop_listening' }))
    updateState('ready')
  }, [state, updateState])

  // ── Chip / text message ───────────────────────────────────────
  const sendText = useCallback((text) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    addTranscript('user', text)
    wsRef.current.send(JSON.stringify({ type: 'text_message', text }))
    updateState('speaking')
  }, [updateState])

  // ── Helpers ───────────────────────────────────────────────────
  const addTranscript = (role, text) => {
    setTranscript(prev => [...prev, { role, text, ts: Date.now() }])
  }

  const playAudioB64 = async (b64) => {
    try {
      const binary = atob(b64)
      const bytes  = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      const ctx    = new AudioContext()
      const buffer = await ctx.decodeAudioData(bytes.buffer)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(ctx.destination)
      source.start()
      updateState('speaking')
      source.onended = () => updateState('ready')
    } catch (e) {
      console.warn('Audio play error:', e)
    }
  }

  const drainAudioQueue = async () => {
    if (audioQueueRef.current.length === 0) {
      isPlayingRef.current = false
      return
    }
    isPlayingRef.current = true
    const chunk = audioQueueRef.current.shift()
    await playAudioB64(chunk)
    drainAudioQueue()
  }

  const float32ToPCM16 = (float32Array) => {
    const int16 = new Int16Array(float32Array.length)
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]))
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
    }
    return int16
  }

  // ── Cleanup ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      wsRef.current?.close()
      mediaStreamRef.current?.getTracks().forEach(t => t.stop())
      audioCtxRef.current?.close()
    }
  }, [])

  return { state, transcript, connect, startListening, stopListening, sendText }
}
