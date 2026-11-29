
import { describe, it, expect, beforeEach } from 'vitest'

describe('Vitest setup', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('verifies that Vitest assertions work', () => {
    expect(2 + 2).toBe(4)
  })

  it('verifies that localStorage is available', () => {
    localStorage.setItem('testKey', 'PlaceBack')

    expect(localStorage.getItem('testKey')).toBe('PlaceBack')
  })
})
