/**
 * AuraCommand — AURA Command AI chat panel (right sidebar).
 * GM types natural language; AURA executes tools and responds.
 */
import React, { useState, useRef, useEffect } from 'react'
import { useAuraCommand } from '../hooks/useAuraCommand'
import s from './AuraCommand.module.css'

const QUICK_ACTIONS = [
  'Morning briefing',
  'Show open tickets',
  'What\'s occupancy today?',
  'Any SLA breaches?',
]

export default function AuraCommand({ hotelId }) {
  const { messages, loading, send, clear } = useAuraCommand(hotelId)
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const submit = (text) => {
    const msg = text || input.trim()
    if (!msg) return
    send(msg)
    setInput('')
  }

  return (
    <div className={s.panel}>
      <div className={s.header}>
        <div className={s.headerLeft}>
          <div className={s.dot} />
          <div>
            <div className={s.title}>AURA Command</div>
            <div className={s.subtitle}>AI Operations Assistant</div>
          </div>
        </div>
        <button className={s.clearBtn} onClick={clear} title="Clear chat">↺</button>
      </div>

      <div className={s.messages}>
        {messages.map((m, i) => (
          <div key={i} className={`${s.msg} ${m.role === 'user' ? s.userMsg : s.aiMsg}`}>
            {m.role === 'assistant' && <div className={s.aiAvatar}>A</div>}
            <div className={`${s.bubble} ${m.error ? s.errorBubble : ''}`}>
              {m.text}
              {m.action && (
                <div className={s.actionTag}>⚡ {formatAction(m.action)}</div>
              )}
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

      {/* Quick actions */}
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
          ➤
        </button>
      </div>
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
  }
  return map[action] || action
}
