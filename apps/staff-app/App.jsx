/**
 * AURA Staff App — root component.
 * Checks Firebase Auth state: shows Login or main navigation accordingly.
 */
import React, { useState, useEffect } from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './src/lib/firebase'
import Login from './src/screens/Login'
import TicketFeed from './src/screens/TicketFeed'
import TicketDetail from './src/screens/TicketDetail'
import { usePushNotifications } from './src/hooks/usePushNotifications'
import { View, ActivityIndicator, StyleSheet } from 'react-native'

const Stack = createNativeStackNavigator()
const HOTEL_ID = process.env.EXPO_PUBLIC_HOTEL_ID || 'demo-hotel'

function MainNav({ user }) {
  usePushNotifications(user?.uid, HOTEL_ID)

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#080E18' },
          headerTintColor: '#E8EEF5',
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen
          name="TicketFeed"
          component={TicketFeed}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="TicketDetail"
          component={TicketDetail}
          options={{ title: 'Ticket Detail', headerBackTitle: 'Back' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  )
}

export default function App() {
  const [user, setUser]       = useState(undefined)  // undefined = loading

  useEffect(() => {
    return onAuthStateChanged(auth, u => setUser(u || null))
  }, [])

  // Loading spinner while Firebase resolves auth state
  if (user === undefined) {
    return (
      <View style={s.loading}>
        <ActivityIndicator color="#1EC8B0" size="large" />
      </View>
    )
  }

  if (!user) {
    return <Login onLogin={u => setUser(u)} />
  }

  return <MainNav user={user} />
}

const s = StyleSheet.create({
  loading: { flex: 1, backgroundColor: '#04080F', alignItems: 'center', justifyContent: 'center' }
})
