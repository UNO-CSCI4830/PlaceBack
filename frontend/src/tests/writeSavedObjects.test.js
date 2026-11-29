
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { writeSavedObjects } from '../utils/storage.js'

describe('writeSavedObjects', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('successfully saves a single object', () => {
    const objects = [
      { id: 1, name: 'Laptop', location: 'Office desk' },
    ]

    expect(writeSavedObjects(objects)).toBe(true)

    expect(
      JSON.parse(localStorage.getItem('placeback-objects'))
    ).toEqual(objects)
  })

  it('successfully saves multiple objects', () => {
    const objects = [
      { id: 1, name: 'Laptop', location: 'Office desk' },
      { id: 2, name: 'Keys', location: 'Kitchen counter' },
      { id: 3, name: 'Wallet', location: 'Bedroom' },
    ]

    expect(writeSavedObjects(objects)).toBe(true)

    expect(
      JSON.parse(localStorage.getItem('placeback-objects'))
    ).toEqual(objects)
  })

  it('successfully saves an empty collection', () => {
    expect(writeSavedObjects([])).toBe(true)

    expect(
      JSON.parse(localStorage.getItem('placeback-objects'))
    ).toEqual([])
  })

  it('overwrites previously saved objects', () => {
    const originalObjects = [
      { id: 1, name: 'Laptop', location: 'Office desk' },
    ]

    const updatedObjects = [
      { id: 1, name: 'Laptop', location: 'Bedroom' },
    ]

    localStorage.setItem(
      'placeback-objects',
      JSON.stringify(originalObjects)
    )

    expect(writeSavedObjects(updatedObjects)).toBe(true)

    expect(
      JSON.parse(localStorage.getItem('placeback-objects'))
    ).toEqual(updatedObjects)
  })

  it('returns false when saving to localStorage fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })

    expect(writeSavedObjects([])).toBe(false)
  })
})
