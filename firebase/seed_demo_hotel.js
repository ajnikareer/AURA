/**
 * Seed script — creates a demo hotel in Firestore for local dev/testing.
 *
 * Run: node firebase/seed_demo_hotel.js
 * Requires: GOOGLE_APPLICATION_CREDENTIALS set, or run via Firebase emulator.
 */

const { initializeApp, cert } = require('firebase-admin/app')
const { getFirestore, Timestamp } = require('firebase-admin/firestore')

initializeApp({ projectId: process.env.GOOGLE_CLOUD_PROJECT || 'aura-demo' })
const db = getFirestore()

async function seed() {
  const HOTEL_ID = 'demo-hotel'

  // ── Hotel config ──────────────────────────────────────
  await db.collection('hotels').doc(HOTEL_ID).set({
    hotel_name:   'The Leela Palace',
    avatar_id:    'mira',
    avatar_name:  'Mira',
    brand_color:  '#1EC8B0',
    accent_color: '#C9956C',
    theme:        'dark',
    logo_url:     null,
    idle_photo_url:    null,
    speaking_gif_url:  null,
    amenities: {
      pool:        'Open 6:00 AM – 10:00 PM. Heated. Towels provided.',
      gym:         'Open 24 hours. Complimentary for all guests.',
      restaurant:  'The Grand Dining — Open 7:00 AM to 11:00 PM.',
      spa:         'Leela Spa — Open 9:00 AM to 9:00 PM. Prior booking recommended.',
      wifi:        'Network: LeelaPalace_Guest | Password: welcome2024',
      checkout:    'Standard checkout: 12:00 PM. Late checkout available on request.',
      parking:     'Complimentary valet parking for all guests.',
    },
    menu_summary: 'Indian, Continental, and local Goan cuisine. Vegetarian, vegan, and Jain options available.',
  })
  console.log('✓ Hotel config seeded')

  // ── Menu items ────────────────────────────────────────
  const menu = [
    { name: 'Dal Makhani',       category: 'mains',    price: 420, emoji: '🫘', description: 'Slow-cooked black lentils, cream, butter, served with naan', available: true, dietary: ['veg'] },
    { name: 'Butter Naan',       category: 'breads',   price: 70,  emoji: '🫓', description: 'Traditional tandoor-baked flatbread with butter', available: true, dietary: ['veg'] },
    { name: 'Paneer Tikka',      category: 'starters', price: 380, emoji: '🍢', description: 'Marinated cottage cheese grilled in tandoor', available: true, dietary: ['veg'] },
    { name: 'Chicken Biryani',   category: 'mains',    price: 580, emoji: '🍛', description: 'Dum-cooked basmati rice with spiced chicken', available: true, dietary: [] },
    { name: 'Masala Chai',       category: 'beverages',price: 120, emoji: '☕', description: 'Spiced Indian tea with milk', available: true, dietary: ['veg'] },
    { name: 'Gulab Jamun',       category: 'desserts', price: 160, emoji: '🍮', description: 'Soft milk-solid dumplings in rose syrup', available: true, dietary: ['veg'] },
    { name: 'Club Sandwich',     category: 'mains',    price: 350, emoji: '🥪', description: 'Triple-decker with grilled chicken, bacon, veggies', available: true, dietary: [] },
    { name: 'Fresh Lime Soda',   category: 'beverages',price: 90,  emoji: '🥤', description: 'Fresh lime juice with soda and mint', available: true, dietary: ['veg','vegan'] },
  ]

  const menuRef = db.collection('hotels').doc(HOTEL_ID).collection('menu')
  for (const item of menu) {
    await menuRef.add(item)
  }
  console.log(`✓ ${menu.length} menu items seeded`)

  // ── Rooms ─────────────────────────────────────────────
  const rooms = []
  for (let i = 1; i <= 20; i++) {
    const roomNum = String(100 + i)
    rooms.push({
      room_number: roomNum,
      type:        i <= 5 ? 'suite' : i <= 15 ? 'deluxe' : 'standard',
      floor:       Math.ceil(i / 5),
      status:      Math.random() > 0.3 ? 'occupied' : 'available',
      guest_name:  Math.random() > 0.3 ? ['Rahul Sharma', 'Priya Patel', 'Amit Singh', 'Anjali Nair', 'Vikram Mehta'][i % 5] : null,
    })
  }
  const roomsRef = db.collection('hotels').doc(HOTEL_ID).collection('rooms')
  for (const room of rooms) {
    await roomsRef.doc(room.room_number).set(room)
  }
  console.log(`✓ ${rooms.length} rooms seeded`)

  // ── Sample open tickets ───────────────────────────────
  const tickets = [
    { type: 'room_dining',  room_number: '104', description: 'Dal Makhani × 1, Butter Naan × 2', priority: 'medium', status: 'open' },
    { type: 'housekeeping', room_number: '108', description: 'Extra pillows requested', priority: 'low', status: 'open' },
    { type: 'maintenance',  room_number: '112', description: 'AC not cooling properly', priority: 'high', status: 'open' },
    { type: 'room_dining',  room_number: '115', description: 'Masala Chai × 2', priority: 'medium', status: 'open' },
  ]
  const ticketsRef = db.collection('hotels').doc(HOTEL_ID).collection('tickets')
  for (const t of tickets) {
    await ticketsRef.add({ ...t, created_at: Timestamp.now() })
  }
  console.log(`✓ ${tickets.length} sample tickets seeded`)

  console.log('\n✅ Demo hotel seeded. Hotel ID:', HOTEL_ID)
  console.log('   Guest app URL: http://localhost:5173/?hotel=demo-hotel&room=304')
}

seed().catch(console.error)
