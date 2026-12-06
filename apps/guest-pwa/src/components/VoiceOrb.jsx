import React, { useEffect, useRef } from 'react'

/**
 * VoiceOrb — Glass-like purple sphere with animated waveform.
 * Renders a rich gradient blob similar to the reference design.
 * aiState: 'idle' | 'connecting' | 'listening' | 'speaking'
 */
export default function VoiceOrb({ aiState, size = 180 }) {
  const canvasRef = useRef(null)
  const animRef   = useRef(null)
  const phase     = useRef(0)
  const bars      = useRef(Array.from({ length: 32 }, () => 0.1))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const dpr = window.devicePixelRatio || 1
    const W = size * dpr
    canvas.width  = W
    canvas.height = W
    canvas.style.width  = size + 'px'
    canvas.style.height = size + 'px'

    const cx = W / 2
    const r  = W * 0.38

    const COLORS = {
      idle:       { glow: '#7C3AED', core: '#5B21B6', light: '#DDD6FE', mid: '#8B5CF6', ring: 'rgba(124,58,237,0.3)' },
      connecting: { glow: '#94A3B8', core: '#64748B', light: '#E2E8F0', mid: '#94A3B8', ring: 'rgba(148,163,184,0.25)' },
      listening:  { glow: '#A78BFA', core: '#7C3AED', light: '#EDE9FE', mid: '#A78BFA', ring: 'rgba(167,139,250,0.4)' },
      speaking:   { glow: '#8B5CF6', core: '#6D28D9', light: '#DDD6FE', mid: '#9333EA', ring: 'rgba(139,92,246,0.45)' },
    }

    function draw() {
      ctx.clearRect(0, 0, W, W)
      phase.current += 0.02

      const state = aiState
      const C     = COLORS[state] || COLORS.idle
      const p     = phase.current

      // Animate bars
      bars.current = bars.current.map((b, i) => {
        if (state === 'speaking') {
          const target = 0.12 + 0.55 * Math.abs(Math.sin(p * 3.0 + i * 0.38))
          return b + (target - b) * 0.16
        }
        if (state === 'listening') {
          const target = 0.08 + 0.3 * Math.abs(Math.sin(p * 1.8 + i * 0.28))
          return b + (target - b) * 0.12
        }
        const target = 0.04 + 0.06 * Math.abs(Math.sin(p * 0.6 + i * 0.18))
        return b + (target - b) * 0.08
      })

      // Outer glow
      const glowGrad = ctx.createRadialGradient(cx, cx, r * 0.8, cx, cx, r * 1.6)
      glowGrad.addColorStop(0, C.ring)
      glowGrad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = glowGrad
      ctx.fillRect(0, 0, W, W)

      // Ripple rings (listening/speaking)
      if (state === 'listening' || state === 'speaking') {
        for (let ring = 0; ring < 3; ring++) {
          const prog  = ((p * 0.4 + ring * 0.33) % 1)
          const rr    = r + prog * r * 0.7
          const alpha = (1 - prog) * (state === 'speaking' ? 0.3 : 0.18)
          ctx.beginPath()
          ctx.arc(cx, cx, rr, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(124,58,237,${alpha})`
          ctx.lineWidth = 1.5 * dpr
          ctx.stroke()
        }
      }

      // Idle breathing ring
      if (state === 'idle') {
        const pulseR = r + (4 + 3 * Math.sin(p * 0.8)) * dpr
        ctx.beginPath()
        ctx.arc(cx, cx, pulseR, 0, Math.PI * 2)
        ctx.strokeStyle = C.ring
        ctx.lineWidth = 1.5 * dpr
        ctx.stroke()
      }

      // Main sphere - rich gradient blob
      const sphereGrad = ctx.createRadialGradient(
        cx - r * 0.25, cx - r * 0.3, r * 0.1,
        cx, cx, r
      )
      sphereGrad.addColorStop(0, C.light)
      sphereGrad.addColorStop(0.35, C.mid)
      sphereGrad.addColorStop(0.7, C.core)
      sphereGrad.addColorStop(1, '#3B0764')
      ctx.beginPath()
      ctx.arc(cx, cx, r, 0, Math.PI * 2)
      ctx.fillStyle = sphereGrad
      ctx.shadowColor = C.glow
      ctx.shadowBlur  = state === 'speaking' ? 40 * dpr : state === 'listening' ? 30 * dpr : 20 * dpr
      ctx.fill()
      ctx.shadowBlur = 0

      // Specular highlight (glass reflection)
      const specGrad = ctx.createRadialGradient(
        cx - r * 0.2, cx - r * 0.35, 0,
        cx - r * 0.2, cx - r * 0.35, r * 0.5
      )
      specGrad.addColorStop(0, 'rgba(255,255,255,0.45)')
      specGrad.addColorStop(0.5, 'rgba(255,255,255,0.12)')
      specGrad.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.beginPath()
      ctx.arc(cx, cx, r, 0, Math.PI * 2)
      ctx.fillStyle = specGrad
      ctx.fill()

      // Waveform bars radiating from center
      const numBars = bars.current.length
      bars.current.forEach((bh, i) => {
        const angle = (i / numBars) * Math.PI * 2 - Math.PI / 2
        const bLen  = r * 0.5 * bh
        const inner = r * 0.55
        const x1 = cx + Math.cos(angle) * inner
        const y1 = cx + Math.sin(angle) * inner
        const x2 = cx + Math.cos(angle) * (inner + bLen)
        const y2 = cx + Math.sin(angle) * (inner + bLen)
        const alpha = state === 'idle' ? 0.15 : state === 'connecting' ? 0.1 : 0.55
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`
        ctx.lineWidth = (r * 0.025) * dpr
        ctx.lineCap = 'round'
        ctx.stroke()
      })

      // Thin border ring
      ctx.beginPath()
      ctx.arc(cx, cx, r, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(255,255,255,${state === 'idle' ? 0.15 : 0.25})`
      ctx.lineWidth = 1 * dpr
      ctx.stroke()

      animRef.current = requestAnimationFrame(draw)
    }

    animRef.current = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(animRef.current)
  }, [aiState, size])

  return <canvas ref={canvasRef} style={{ display: 'block' }} />
}
