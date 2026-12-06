/**
 * WaveVisualizer — Multi-layered animated sine wave visualizer.
 * Replaces VoiceOrb. Full-width canvas.
 *
 * States:
 *  idle        → subtle slow breathing waves
 *  connecting  → gentle pulsing single wave
 *  listening   → medium waves, slightly erratic (user speaking)
 *  speaking    → large dynamic multi-wave (AI responding)
 */
import React, { useEffect, useRef } from 'react'

export default function WaveVisualizer({ aiState, height = 160, darkMode = false }) {
  const canvasRef = useRef(null)
  const animRef   = useRef(null)
  const phase     = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx   = canvas.getContext('2d')
    const dpr   = window.devicePixelRatio || 1
    let W       = canvas.offsetWidth

    const resize = () => {
      W = canvas.offsetWidth
      canvas.width  = W * dpr
      canvas.height = height * dpr
      canvas.style.width  = W + 'px'
      canvas.style.height = height + 'px'
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    // Wave configs per state
    const STATE_WAVES = {
      idle: [
        { amp: 10, freq: 0.012, speed: 0.012, opacity: 0.35, lineW: 2.5, hue: 265 },
        { amp: 6,  freq: 0.018, speed: 0.008, opacity: 0.20, lineW: 1.5, hue: 280 },
      ],
      connecting: [
        { amp: 8,  freq: 0.014, speed: 0.018, opacity: 0.4,  lineW: 2,   hue: 260 },
      ],
      listening: [
        { amp: 28, freq: 0.016, speed: 0.03,  opacity: 0.65, lineW: 3,   hue: 262 },
        { amp: 18, freq: 0.024, speed: 0.045, opacity: 0.45, lineW: 2,   hue: 280 },
        { amp: 10, freq: 0.038, speed: 0.055, opacity: 0.25, lineW: 1.5, hue: 300 },
      ],
      speaking: [
        { amp: 42, freq: 0.014, speed: 0.055, opacity: 0.70, lineW: 3.5, hue: 258 },
        { amp: 28, freq: 0.022, speed: 0.075, opacity: 0.50, lineW: 2.5, hue: 275 },
        { amp: 16, freq: 0.034, speed: 0.095, opacity: 0.35, lineW: 1.5, hue: 295 },
        { amp: 8,  freq: 0.052, speed: 0.11,  opacity: 0.20, lineW: 1,   hue: 310 },
      ],
    }

    // Smooth amplitude transition
    const currentAmps = useRef ? [] : []
    let targetWaves = STATE_WAVES[aiState] || STATE_WAVES.idle
    let blendedAmps = targetWaves.map(w => ({ ...w, currentAmp: w.amp * 0.1 }))

    function drawWave(waveConfig, phaseOffset, currentAmp) {
      const scaledW = W * dpr
      const scaledH = height * dpr
      const midY    = scaledH * 0.5

      ctx.beginPath()
      const step = 4

      for (let x = 0; x <= scaledW; x += step) {
        // Multiple harmonics for organic feel
        const y = midY
          + Math.sin(x * waveConfig.freq + phaseOffset) * currentAmp * dpr
          + Math.sin(x * waveConfig.freq * 1.7 + phaseOffset * 0.6) * currentAmp * 0.4 * dpr
          + Math.sin(x * waveConfig.freq * 0.5 + phaseOffset * 1.3) * currentAmp * 0.25 * dpr

        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }

      // Create gradient stroke
      const grad = ctx.createLinearGradient(0, 0, scaledW, 0)
      grad.addColorStop(0,   `hsla(${waveConfig.hue}, 80%, 70%, 0)`)
      grad.addColorStop(0.2, `hsla(${waveConfig.hue}, 80%, 70%, ${waveConfig.opacity})`)
      grad.addColorStop(0.5, `hsla(${waveConfig.hue}, 85%, 65%, ${waveConfig.opacity})`)
      grad.addColorStop(0.8, `hsla(${waveConfig.hue}, 80%, 70%, ${waveConfig.opacity})`)
      grad.addColorStop(1,   `hsla(${waveConfig.hue}, 80%, 70%, 0)`)

      ctx.strokeStyle = grad
      ctx.lineWidth   = waveConfig.lineW * dpr
      ctx.lineCap     = 'round'
      ctx.lineJoin    = 'round'

      // Shadow glow
      ctx.shadowColor = `hsla(${waveConfig.hue}, 80%, 65%, 0.6)`
      ctx.shadowBlur  = aiState === 'speaking' ? 18 * dpr : aiState === 'listening' ? 10 * dpr : 6 * dpr
      ctx.stroke()
      ctx.shadowBlur  = 0
    }

    function draw() {
      const scaledW = W * dpr
      const scaledH = height * dpr

      ctx.clearRect(0, 0, scaledW, scaledH)

      // Draw subtle center line
      const midY = scaledH * 0.5
      ctx.beginPath()
      ctx.moveTo(0, midY)
      ctx.lineTo(scaledW, midY)
      ctx.strokeStyle = darkMode ? 'rgba(167,139,250,0.08)' : 'rgba(124,58,237,0.06)'
      ctx.lineWidth   = 1 * dpr
      ctx.stroke()

      // Update target waves based on current aiState
      const waves = STATE_WAVES[aiState] || STATE_WAVES.idle

      // Blend amplitudes smoothly
      while (blendedAmps.length < waves.length) {
        blendedAmps.push({ ...waves[blendedAmps.length], currentAmp: 0 })
      }

      waves.forEach((w, i) => {
        if (!blendedAmps[i]) blendedAmps[i] = { ...w, currentAmp: 0 }
        // Smooth lerp toward target amplitude
        blendedAmps[i].currentAmp += (w.amp - blendedAmps[i].currentAmp) * 0.08
        const phaseOffset = phase.current * w.speed * 60 + i * 1.4
        drawWave(w, phaseOffset, blendedAmps[i].currentAmp)
      })

      // Fade out extra waves if state changed to fewer waves
      for (let i = waves.length; i < blendedAmps.length; i++) {
        if (blendedAmps[i].currentAmp > 0.5) {
          blendedAmps[i].currentAmp *= 0.9
          const phaseOffset = phase.current * blendedAmps[i].speed * 60 + i * 1.4
          drawWave(blendedAmps[i], phaseOffset, blendedAmps[i].currentAmp)
        }
      }

      phase.current += 0.016
      animRef.current = requestAnimationFrame(draw)
    }

    animRef.current = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(animRef.current)
      ro.disconnect()
    }
  }, [aiState, height, darkMode])

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: 'block',
        width: '100%',
        height: height + 'px',
        borderRadius: 0,
      }}
    />
  )
}
