/**
 * Login — Firebase Auth login for hotel staff.
 * Staff enter their MOBILE NUMBER + password (credentials shared by admin).
 * Internally maps: mobile → `{mobile}@{HOTEL_ID}.aura` for Firebase Auth.
 */
import React, { useState } from 'react'
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../lib/firebase'

const HOTEL_ID = process.env.EXPO_PUBLIC_HOTEL_ID || 'demo-hotel'

// Login screen is always light — matches professional hotel brand feel
const C = {
  bg:     '#EDE9FE',
  bg2:    '#FFFFFF',
  bg3:    'rgba(237,233,254,0.6)',
  text:   '#1E0A3C',
  dim:    '#64748B',
  border: '#DDD6FE',
  primary: '#7C3AED',
}

/** Convert mobile number to the Firebase Auth email format */
const mobileToEmail = (mobile) => `${mobile.trim()}@${HOTEL_ID}.aura`

const notify = (title, msg) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(`${title}\n\n${msg}`)
  else Alert.alert(title, msg, [{ text: 'OK' }])
}

export default function Login({ onLogin }) {
  const [mobile, setMobile]     = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)

  const signIn = async () => {
    const mob = mobile.trim()
    if (!mob || !password) return
    setLoading(true)
    try {
      const email = mobileToEmail(mob)
      const cred  = await signInWithEmailAndPassword(auth, email, password)
      onLogin?.(cred.user)
    } catch (err) {
      notify(
        'Login Failed',
        'Invalid mobile number or password.\nContact your hotel admin for credentials.'
      )
    } finally {
      setLoading(false)
    }
  }

  const demoLogin = async () => {
    // Demo account: mobile 9999999999 → staff@demo-hotel.com (legacy seed)
    // Try both formats to handle legacy + new format
    setLoading(true)
    try {
      const cred = await signInWithEmailAndPassword(auth, 'staff@demo-hotel.com', 'aura@2024')
      onLogin?.(cred.user)
    } catch {
      try {
        const cred = await signInWithEmailAndPassword(auth, mobileToEmail('9999999999'), 'Aura@2024')
        onLogin?.(cred.user)
      } catch {
        notify(
          'Demo Credentials',
          'Use staff@demo-hotel.com / aura@2024 or 9999999999 / Aura@2024.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Logo mark */}
      <View style={s.logoSection}>
        <View style={s.logoMark}>
          <Text style={s.logoMarkText}>A</Text>
        </View>
        <Text style={s.logoName}>AURA Staff</Text>
        <Text style={s.hotelName}>The Leela Palace</Text>
      </View>

      {/* Login card */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Staff Login</Text>
        <Text style={s.cardSub}>Use the credentials provided by your hotel admin</Text>

        <View style={s.fieldWrap}>
          <Text style={s.fieldLabel}>MOBILE NUMBER</Text>
          <TextInput
            style={s.input}
            value={mobile}
            onChangeText={t => setMobile(t.replace(/\D/g, ''))}
            placeholder="e.g. 9876543210"
            placeholderTextColor={C.dim}
            keyboardType="phone-pad"
            returnKeyType="next"
            maxLength={15}
          />
        </View>

        <View style={s.fieldWrap}>
          <Text style={s.fieldLabel}>PASSWORD</Text>
          <TextInput
            style={s.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={C.dim}
            secureTextEntry
            returnKeyType="done"
            onSubmitEditing={signIn}
          />
        </View>

        <TouchableOpacity
          style={[s.btn, loading && s.btnDisabled]}
          onPress={signIn}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.btnText}>Sign In</Text>
          }
        </TouchableOpacity>

        {/* Demo login for judges / testing */}
        <TouchableOpacity
          style={[s.demoBtn, loading && s.btnDisabled]}
          onPress={demoLogin}
          disabled={loading}
          activeOpacity={0.8}
        >
          <Text style={s.demoBtnText}>Demo Login (Hackathon)</Text>
        </TouchableOpacity>
      </View>

      <Text style={s.footer}>
        Problems signing in? Contact your hotel manager.
      </Text>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 24 },

  // Logo section
  logoSection:  { alignItems: 'center', marginBottom: 32 },
  logoMark:     { width: 64, height: 64, borderRadius: 20, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 14, shadowColor: C.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  logoMarkText: { color: '#fff', fontSize: 30, fontWeight: '800' },
  logoName:     { color: C.text, fontSize: 22, fontWeight: '800', letterSpacing: 0.5 },
  hotelName:    { color: C.dim, fontSize: 13, marginTop: 4, fontWeight: '500' },

  // Card
  card:         { backgroundColor: C.bg2, borderRadius: 20, padding: 28, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 4 },
  cardTitle:    { color: C.text, fontSize: 20, fontWeight: '700', marginBottom: 6 },
  cardSub:      { color: C.dim, fontSize: 12, marginBottom: 24, lineHeight: 18 },

  // Fields
  fieldWrap:    { marginBottom: 16 },
  fieldLabel:   { color: C.dim, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8 },
  input:        {
    backgroundColor: C.bg3,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 13,
    color: C.text,
    fontSize: 14,
  },

  // Buttons
  btn:          { backgroundColor: C.primary, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 8 },
  btnDisabled:  { opacity: 0.6 },
  btnText:      { color: '#fff', fontSize: 15, fontWeight: '700' },
  demoBtn:      { borderRadius: 12, padding: 13, alignItems: 'center', marginTop: 10, borderWidth: 1.5, borderColor: C.primary, borderStyle: 'dashed' },
  demoBtnText:  { color: C.primary, fontSize: 13, fontWeight: '600' },

  footer:       { color: C.dim, fontSize: 11, textAlign: 'center', marginTop: 24 },
})
