
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readSavedObjects } from '../utils/storage.js'

describe('readSavedObjects', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('returns starter objects when no saved data exists', () => {
    const result = readSavedObjects()

    expect(result.map((item) => item.name)).toEqual([
      'Nintendo Switch',
      'Spare Keys',
      'PS5 Controller',
    ])
  })

  it('returns objects saved in localStorage', () => {
    const savedObjects = [
      {
        id: 4,
        name: 'Laptop',
        location: 'Office desk',
        notes: 'Used for school',
        category: 'Electronics',
        emoji: '💻',
        updatedAt: 'Just added',
      },
    ]

    localStorage.setItem(
      'placeback-objects',
      JSON.stringify(savedObjects)
    )

    expect(readSavedObjects()).toEqual(savedObjects)
  })

  it('returns an empty array when the saved collection is empty', () => {
    localStorage.setItem('placeback-objects', '[]')

    expect(readSavedObjects()).toEqual([])
  })

  it('returns starter objects when saved JSON is invalid', () => {
    localStorage.setItem('placeback-objects', 'invalid JSON')

    expect(readSavedObjects().map((item) => item.name)).toEqual([
      'Nintendo Switch',
      'Spare Keys',
      'PS5 Controller',
    ])
  })

  it('returns starter objects when storage access fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })

    expect(readSavedObjects().map((item) => item.name)).toEqual([
      'Nintendo Switch',
      'Spare Keys',
      'PS5 Controller',
    ])
  })
})
