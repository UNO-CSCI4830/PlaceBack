
import { describe, it, expect } from 'vitest'
import { getPageTitle } from '../utils/navigation.js'

describe('getPageTitle', () => {
  it('returns My Objects for the home view', () => {
    expect(getPageTitle('home', null)).toBe('My Objects')
  })

  it('returns Add Object when creating a new object', () => {
    expect(getPageTitle('form', null)).toBe('Add Object')
  })

  it('returns Edit Object when editing an existing object', () => {
    expect(getPageTitle('form', 1)).toBe('Edit Object')
  })

  it('returns Object Details for the details view', () => {
    expect(getPageTitle('details', null)).toBe('Object Details')
  })

  it('returns My Locations for the locations view', () => {
    expect(getPageTitle('locations', null)).toBe('My Locations')
  })

  it('returns Notes & Reminders for the reminders view', () => {
    expect(getPageTitle('reminders', null)).toBe('Notes & Reminders')
  })

  it('returns My Objects for an unrecognized view', () => {
    expect(getPageTitle('invalid', null)).toBe('My Objects')
  })
})
