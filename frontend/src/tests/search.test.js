import { describe, it, expect } from 'vitest'
import {
  normalizeSearchQuery,
  matchesSearch,
  matchesCategory,
  validateObject,
} from '../utils/validationSearch.js'

describe('Validation and Search Criteria Unit Tests', () => {
  const mockItem = {
    name: 'Silver Keys',
    location: 'Library 2nd Floor',
    notes: 'Attached to a red lanyard',
    category: 'Household',
  }

  it('normalizeSearchQuery() trims whitespace and converts text to lowercase', () => {
    expect(normalizeSearchQuery('  Silver Keys  ')).toBe('silver keys')
    expect(normalizeSearchQuery('ELECTRONICS')).toBe('electronics')
    expect(normalizeSearchQuery('   ')).toBe('')
    expect(normalizeSearchQuery('')).toBe('')
  })

  it('matchesSearch() matches across name, location, notes, and category', () => {
    expect(matchesSearch(mockItem, 'keys')).toBe(true)
    expect(matchesSearch(mockItem, 'library')).toBe(true)
    expect(matchesSearch(mockItem, 'lanyard')).toBe(true)
    expect(matchesSearch(mockItem, 'household')).toBe(true)
    expect(matchesSearch(mockItem, '  SILVER KEYS  ')).toBe(true)
    expect(matchesSearch(mockItem, '')).toBe(true)
    expect(matchesSearch(mockItem, 'laptop')).toBe(false)
    expect(matchesSearch({ name: 'Wallet', notes: null }, 'wallet')).toBe(true)
  })

  it('matchesCategory() filters accurately for All and specific categories', () => {
    expect(matchesCategory(mockItem, 'All')).toBe(true)
    expect(matchesCategory(mockItem, 'Household')).toBe(true)
    expect(matchesCategory(mockItem, 'Electronics')).toBe(false)
  })

  it('validateObject() requires non-empty name and location fields', () => {
    expect(validateObject({ name: 'Keys', location: 'Kitchen counter' })).toBe(true)
    expect(validateObject({ name: '  Keys  ', location: '  Desk  ' })).toBe(true)
    expect(validateObject({ name: '', location: 'Kitchen' })).toBe(false)
    expect(validateObject({ name: 'Keys', location: '   ' })).toBe(false)
    expect(validateObject(null)).toBe(false)
  })
})
