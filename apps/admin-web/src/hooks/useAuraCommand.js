/**
 * useAuraCommand — Admin AI chat hook.
 * Calls POST /api/admin/chat on the FastAPI backend.
 * Maintains conversation history for multi-turn context.
 */
import { useState, useCallback } from 'react'

const API = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8000'

export function useAuraCommand(hotelId, userName = 'Manager') {
  const [messages, setMessages]   = useState([
    { role: 'assistant', text: `Good morning! I'm AURA Command. I have a live view of your property. How can I help?` }
  ])
  const [history, setHistory]     = useState([])  // Gemini-format history
  const [loading, setLoading]     = useState(false)
  const [lastAction, setLastAction] = useState(null)

  const send = useCallback(async (text) => {
    if (!text.trim() || loading) return

    // Optimistically add user message
    setMessages(prev => [...prev, { role: 'user', text }])
    setLoading(true)

    try {
      const res = await fetch(`${API}/api/admin/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hotel_id:  hotelId,
          message:   text,
          history:   history,
          user_name: userName,
        })
      })

      const data = await res.json()

      setMessages(prev => [...prev, { role: 'assistant', text: data.reply, action: data.tool_executed }])
      setLastAction(data.tool_executed ? { name: data.tool_executed, data: data.data } : null)

      // Update history for next turn
      setHistory(prev => [
        ...prev,
        { role: 'user',  parts: [{ text }] },
        { role: 'model', parts: [{ text: data.reply }] },
      ])
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Connection error. Please check the backend.', error: true }])
    } finally {
      setLoading(false)
    }
  }, [hotelId, history, loading, userName])

  const clear = useCallback(() => {
    setMessages([{ role: 'assistant', text: `Conversation cleared. How can I help?` }])
    setHistory([])
    setLastAction(null)
  }, [])

  return { messages, loading, lastAction, send, clear }
}
