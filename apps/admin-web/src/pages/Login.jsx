import React, { useState } from 'react'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../lib/firebase'
import s from './Login.module.css'

export default function Login() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await signInWithEmailAndPassword(auth, email, password)
      // App.jsx auth listener will handle redirect
    } catch (err) {
      setError(err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password'
        ? 'Invalid email or password.'
        : err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={s.page}>
      <div className={s.card}>
        {/* Logo */}
        <div className={s.logoRow}>
          <div className={s.logoMark}>A</div>
          <div>
            <div className={s.logoName}>AURA</div>
            <div className={s.logoSub}>Hotel Management Console</div>
          </div>
        </div>

        <div className={s.title}>Welcome back</div>
        <div className={s.sub}>Sign in to your admin account</div>

        <form onSubmit={handleSubmit} className={s.form}>
          <div className={s.fieldGroup}>
            <label className={s.label}>Email</label>
            <input className={s.input} type="email" value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="admin@yourhotel.com" required />
          </div>
          <div className={s.fieldGroup}>
            <label className={s.label}>Password</label>
            <input className={s.input} type="password" value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••" required />
          </div>
          {error && <div className={s.error}>{error}</div>}
          <button className={s.btn} type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In →'}
          </button>
        </form>

        <div className={s.hint}>
          Contact your AURA administrator for access credentials.
        </div>
      </div>
    </div>
  )
}
