/**
 * Login — Firebase Auth email/password login for hotel staff.
 * On success, writes FCM token to Firestore and navigates to TicketFeed.
 */
import React, { useState } from 'react'
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert
} from 'react-native'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../lib/firebase'

const C = {
  bg: '#04080F', bg2: '#080E18', bg3: '#0E1522',
  teal: '#1EC8B0', gold: '#C9956C', text: '#E8EEF5', dim: '#8898AA', border: '#1A2535'
}

export default function Login({ onLogin }) {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)

  const signIn = async () => {
    if (!email || !password) return
    setLoading(true)
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password)
      onLogin?.(cred.user)
    } catch (err) {
      Alert.alert('Login Failed', err.message || 'Invalid credentials')
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Logo */}
      <View style={s.logoRow}>
        <View style={s.logoMark}>
          <Text style={s.logoText}>A</Text>
        </View>
        <View>
          <Text style={s.logoName}>AURA Staff</Text>
          <Text style={s.logoClaim}>Hotel Operations Platform</Text>
        </View>
      </View>

      {/* Card */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Staff Sign In</Text>
        <Text style={s.cardSub}>Use the credentials provided by your hotel admin</Text>

        <View style={s.fieldWrap}>
          <Text style={s.fieldLabel}>EMAIL</Text>
          <TextInput
            style={s.input}
            value={email}
            onChangeText={setEmail}
            placeholder="staff@hotel.com"
            placeholderTextColor={C.dim}
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="next"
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
          activeOpacity={0.8}
        >
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.btnText}>Sign In</Text>
          }
        </TouchableOpacity>
      </View>

      <Text style={s.footer}>
        Problems signing in? Contact your hotel manager.
      </Text>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  container:  { flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 24 },
  logoRow:    { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 36, justifyContent: 'center' },
  logoMark:   { width: 48, height: 48, borderRadius: 14, backgroundColor: C.teal, alignItems: 'center', justifyContent: 'center' },
  logoText:   { color: '#fff', fontSize: 24, fontWeight: '800' },
  logoName:   { color: C.text, fontSize: 20, fontWeight: '700' },
  logoClaim:  { color: C.dim, fontSize: 11, marginTop: 2 },

  card:       { backgroundColor: C.bg2, borderWidth: 1, borderColor: C.border, borderRadius: 18, padding: 24 },
  cardTitle:  { color: C.text, fontSize: 20, fontWeight: '700', marginBottom: 6 },
  cardSub:    { color: C.dim, fontSize: 12, marginBottom: 24, lineHeight: 18 },

  fieldWrap:  { marginBottom: 16 },
  fieldLabel: { color: C.dim, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8 },
  input:      {
    backgroundColor: C.bg3, borderWidth: 1, borderColor: C.border,
    borderRadius: 10, padding: 13, color: C.text, fontSize: 14,
  },

  btn:        { backgroundColor: C.teal, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 8 },
  btnDisabled:{ opacity: 0.6 },
  btnText:    { color: '#fff', fontSize: 15, fontWeight: '700' },

  footer:     { color: C.dim, fontSize: 11, textAlign: 'center', marginTop: 24 },
})
