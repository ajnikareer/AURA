/**
 * usePushNotifications — registers device for FCM and handles incoming notifications.
 * When a new high-priority ticket arrives, FCM triggers a push.
 * Staff taps notification → opens TicketDetail screen.
 *
 * On web (browser demo), push registration is skipped gracefully —
 * real-time ticket updates still work via Firestore onSnapshot.
 */
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { doc, updateDoc, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'

// staffId / userId — the Firebase Auth UID of the logged-in staff member
export function usePushNotifications(staffId, hotelId) {
  const notifListener    = useRef()
  const responseListener = useRef()

  useEffect(() => {
    // Skip push registration on web — Firestore real-time is used instead
    if (Platform.OS === 'web') return

    // Lazy-load Expo notification modules (native only)
    let Notifications, Device
    Promise.all([
      import('expo-notifications'),
      import('expo-device'),
    ]).then(([N, D]) => {
      Notifications = N
      Device = D

      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge:  true,
        }),
      })

      registerForPush(Notifications, Device, staffId, hotelId)

      notifListener.current = Notifications.addNotificationReceivedListener(notif => {
        console.log('[AURA Push] received:', notif)
      })

      responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
        const data = response.notification.request.content.data
        if (data?.ticketId) {
          console.log('[AURA Push] navigate to ticket:', data.ticketId)
        }
      })
    })

    return () => {
      if (Notifications) {
        if (notifListener.current)    Notifications.removeNotificationSubscription(notifListener.current)
        if (responseListener.current) Notifications.removeNotificationSubscription(responseListener.current)
      }
    }
  }, [staffId, hotelId])
}

async function registerForPush(Notifications, Device, staffId, hotelId) {
  if (!Device.isDevice) return

  const { status: existing } = await Notifications.getPermissionsAsync()
  let finalStatus = existing
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync()
    finalStatus = status
  }
  if (finalStatus !== 'granted') return

  const token = (await Notifications.getExpoPushTokenAsync()).data
  console.log('[AURA Push] FCM token:', token)

  if (staffId && hotelId) {
    // Update the staff member's own record (existing behaviour)
    await updateDoc(doc(db, 'staff', staffId), {
      fcm_token: token,
      hotel_id:  hotelId,
    })

    // Also write to fcm_tokens/{userId} so the backend can send targeted pushes
    await setDoc(
      doc(db, 'fcm_tokens', staffId),
      {
        token,
        hotel_id:   hotelId,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    )
  }
}
