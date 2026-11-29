const starterObjects = [
  {
    id: 1,
    name: 'Nintendo Switch',
    location: 'Bedroom closet',
    notes: 'Put here so I remember where I stored it.',
    category: 'Electronics',
    emoji: '🎮',
    updatedAt: 'Recently added',
  },
  {
    id: 2,
    name: 'Spare Keys',
    location: 'Desk drawer',
    notes: 'Backup keys for the house.',
    category: 'Household',
    emoji: '🔑',
    updatedAt: 'Recently added',
  },
  {
    id: 3,
    name: 'PS5 Controller',
    location: 'TV stand',
    notes: "Kept here when I'm not using it.",
    category: 'Electronics',
    emoji: '🕹️',
    updatedAt: 'Recently added',
  },
]

export function readSavedObjects() {
  try {
    const saved = localStorage.getItem('placeback-objects')
    return saved ? JSON.parse(saved) : starterObjects
  } catch {
    return starterObjects
  }
}


export function writeSavedObjects(objects) {
  try {
    localStorage.setItem(
      'placeback-objects',
      JSON.stringify(objects)
    )
    return true
  } catch {
    return false
  }
}
