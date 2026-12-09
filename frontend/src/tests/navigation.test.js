
import { describe, expect, it } from 'vitest'
import {
  getViewFromHash,
  getHashFromView,
} from '../utils/navigation.js'

describe('getViewFromHash', () => {
  it('returns home for the dashboard hash', () => {
    expect(getViewFromHash('#dashboard')).toBe('home')
  })

  it('returns locations for the locations hash', () => {
    expect(getViewFromHash('#locations')).toBe('locations')
  })

  it('returns reminders for the reminders hash', () => {
    expect(getViewFromHash('#reminders')).toBe('reminders')
  })

  it('defaults to home when the hash is empty', () => {
    expect(getViewFromHash('')).toBe('home')
  })

  it('defaults to home for an invalid hash', () => {
    expect(getViewFromHash('#invalid')).toBe('home')
  })

  it('defaults to home for an undefined hash', () => {
    expect(getViewFromHash(undefined)).toBe('home')
  })

  it('does not restore an unfinished object form', () => {
    expect(getViewFromHash('#form')).toBe('home')
  })

  it('does not restore an object details view', () => {
    expect(getViewFromHash('#details')).toBe('home')
  })
})

describe('getHashFromView', () => {
  it('returns the dashboard hash for home', () => {
    expect(getHashFromView('home')).toBe('#dashboard')
  })

  it('returns the locations hash for locations', () => {
    expect(getHashFromView('locations')).toBe('#locations')
  })

  it('returns the reminders hash for reminders', () => {
    expect(getHashFromView('reminders')).toBe('#reminders')
  })

  it('does not generate a hash for object forms', () => {
    expect(getHashFromView('form')).toBeNull()
  })

  it('does not generate a hash for object details', () => {
    expect(getHashFromView('details')).toBeNull()
  })

  it('returns null for an invalid view', () => {
    expect(getHashFromView('invalid')).toBeNull()
  })

  it('returns null for an undefined view', () => {
    expect(getHashFromView(undefined)).toBeNull()
  })
})

describe('navigation round-trip consistency', () => {
  it.each(['home', 'locations', 'reminders'])(
    'preserves the %s view when converted to a hash and back',
    (view) => {
      expect(getViewFromHash(getHashFromView(view))).toBe(view)
    },
  )
})
