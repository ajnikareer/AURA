/**
 * AURA Staff App — root component.
 * Checks Firebase Auth state: shows Login or main navigation accordingly.
 */
import React, { useState, useEffect } from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { onAuthStateChanged } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { auth, db } from './src/lib/firebase'
import Login from './src/screens/Login'
import TicketFeed from './src/screens/TicketFeed'
import TicketDetail from './src/screens/TicketDetail'
import OrderFeed from './src/screens/OrderFeed'
import { usePushNotifications } from './src/hooks/usePushNotifications'
import { View, Text, ActivityIndicator, StyleSheet, Platform, useWindowDimensions } from 'react-native'

const Stack  = createNativeStackNavigator()
const Tab    = createBottomTabNavigator()
const HOTEL_ID = process.env.EXPO_PUBLIC_HOTEL_ID || 'demo-hotel'

// Tab icon components — crisp SVG on web, styled Views on native
function TicketTabIcon({ color }) {
  if (Platform.OS === 'web') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <path d="M9 14l2 2 4-4" />
      </svg>
    )
  }
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 16, height: 16, borderRadius: 3, borderWidth: 2, borderColor: color }}>
        <View style={{ position: 'absolute', top: 3, left: 3, width: 5, height: 8, borderBottomWidth: 2, borderRightWidth: 2, borderColor: color, transform: [{ rotate: '45deg' }] }} />
      </View>
    </View>
  )
}

function OrderTabIcon({ color }) {
  if (Platform.OS === 'web') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2" />
        <line x1="7" y1="2" x2="7" y2="22" />
        <path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7" />
      </svg>
    )
  }
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: color }} />
      <View style={{ position: 'absolute', bottom: 2, width: 10, height: 2, borderRadius: 1, backgroundColor: color }} />
    </View>
  )
}

// Tickets stack — TicketFeed + TicketDetail
function TicketsStack({ darkMode, toggleDark, staffName }) {
  const headerBg    = darkMode ? '#0D0A1A' : '#FFFFFF'
  const headerTint  = darkMode ? '#E8E0FF' : '#1E0A3C'
  return (
    <Stack.Navigator screenOptions={{
      headerStyle: { backgroundColor: headerBg },
      headerTintColor: headerTint,
      headerTitleStyle: { fontWeight: '700' },
      headerShadowVisible: true,
    }}>
      <Stack.Screen name="TicketFeed" options={{ headerShown: false }}>
        {(props) => <TicketFeed {...props} darkMode={darkMode} toggleDark={toggleDark} staffName={staffName} />}
      </Stack.Screen>
      <Stack.Screen
        name="TicketDetail"
        component={TicketDetail}
        options={{ title: 'Ticket Detail', headerBackTitle: 'Back' }}
      />
    </Stack.Navigator>
  )
}

function MainNav({ user, darkMode, toggleDark }) {
  usePushNotifications(user?.uid, HOTEL_ID)
  const [staffName, setStaffName] = useState(user?.displayName || '')

  useEffect(() => {
    if (!user) return
    let cancelled = false
    const loadName = async () => {
      try {
        const snap = await getDoc(doc(db, 'staff', user.uid))
        if (!cancelled && snap.exists() && snap.data()?.name) {
          setStaffName(snap.data().name)
          return
        }
        if (user.email) {
          const q = query(collection(db, 'hotels', HOTEL_ID, 'staff'), where('auth_email', '==', user.email))
          const res = await getDocs(q)
          if (!cancelled && !res.empty && res.docs[0].data()?.name) {
            setStaffName(res.docs[0].data().name)
            return
          }
        }
      } catch {}
      if (!cancelled && !staffName) {
        setStaffName(user.email?.split('@')[0] || 'Staff')
      }
    }
    loadName()
    return () => { cancelled = true }
  }, [user])

  const tabBg      = darkMode ? '#0D0A1A' : '#FFFFFF'
  const tabBorder  = darkMode ? 'rgba(90,70,140,0.4)' : '#DDD6FE'
  const tabActive  = darkMode ? '#A78BFA' : '#7C3AED'
  const tabInactive= darkMode ? '#6B5B8D' : '#94A3B8'

  return (
    <NavigationContainer documentTitle={{ formatter: () => 'AURA Staff' }}>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: true,
          tabBarLabelPosition: 'below-icon',
          tabBarStyle: {
            backgroundColor: tabBg,
            borderTopColor: tabBorder,
            borderTopWidth: 1,
            paddingBottom: 10,
            paddingTop: 8,
            height: 64,
          },
          tabBarActiveTintColor:   tabActive,
          tabBarInactiveTintColor: tabInactive,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 2 },
        }}
      >
        <Tab.Screen
          name="Tickets"
          options={{
            tabBarLabel: ({ color }) => <Text style={{ fontSize: 11, fontWeight: '700', color, marginTop: 2 }}>Tasks</Text>,
            tabBarIcon: ({ color }) => <TicketTabIcon color={color} />,
          }}
        >
          {() => <TicketsStack darkMode={darkMode} toggleDark={toggleDark} staffName={staffName} />}
        </Tab.Screen>

        <Tab.Screen
          name="Orders"
          options={{
            tabBarLabel: ({ color }) => <Text style={{ fontSize: 11, fontWeight: '700', color, marginTop: 2 }}>Room Dining</Text>,
            tabBarIcon: ({ color }) => <OrderTabIcon color={color} />,
          }}
        >
          {(props) => <OrderFeed {...props} darkMode={darkMode} toggleDark={toggleDark} staffName={staffName} />}
        </Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
  )
}

function PhoneFrame({ children }) {
  const { width } = useWindowDimensions()
  if (Platform.OS !== 'web' || width < 500) return children
  return (
    <View style={{ flex: 1, backgroundColor: '#120D2A', alignItems: 'center', justifyContent: 'center', paddingVertical: 16 }}>
      <View style={{
        width: '100%', maxWidth: 420, height: '94vh', maxHeight: 860,
        borderRadius: 36, overflow: 'hidden',
        borderWidth: 6, borderColor: '#2A2248',
        shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 24,
        backgroundColor: '#EDE9FE',
      }}>
        {children}
      </View>
    </View>
  )
}

export default function App() {
  const [user, setUser]         = useState(undefined)   // undefined = loading
  const [darkMode, setDarkMode] = useState(false)        // light mode by default

  const toggleDark = () => setDarkMode(d => !d)

  useEffect(() => {
    return onAuthStateChanged(auth, u => setUser(u || null))
  }, [])

  // Loading spinner while Firebase resolves auth state
  if (user === undefined) {
    return (
      <PhoneFrame>
        <View style={[s.loading, { backgroundColor: darkMode ? '#0D0A1A' : '#EDE9FE' }]}>
          <ActivityIndicator color="#7C3AED" size="large" />
        </View>
      </PhoneFrame>
    )
  }

  if (!user) {
    return (
      <PhoneFrame>
        <Login onLogin={u => setUser(u)} />
      </PhoneFrame>
    )
  }

  return (
    <PhoneFrame>
      <MainNav user={user} darkMode={darkMode} toggleDark={toggleDark} />
    </PhoneFrame>
  )
}

const s = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
