import { describe, it, expect } from 'vitest'
import {
  matchesSearch,
  matchesCategory,
  filterObjects,
  getUniqueLocations,
} from '../utils/searchManagement.js'

const sampleObjects = [
  {
    name: 'Gaming Laptop',
    location: 'Bedroom',
    notes: 'Gaming computer',
    category: 'Electronics',
  },
  {
    name: 'Winter Coat',
    location: 'Closet',
    notes: 'Blue winter jacket',
    category: 'Clothing',
  },
  {
    name: 'Camera',
    location: 'Bedroom',
    notes: 'Digital camera',
    category: 'Electronics',
  },
]

describe('Search and Management Functions', () => {
  it('matchesSearch finds objects by name, location, notes, and category', () => {
    expect(matchesSearch(sampleObjects[0], 'laptop')).toBe(true)
    expect(matchesSearch(sampleObjects[0], 'bedroom')).toBe(true)
    expect(matchesSearch(sampleObjects[0], 'gaming computer')).toBe(true)
    expect(matchesSearch(sampleObjects[0], 'electronics')).toBe(true)
    expect(matchesSearch(sampleObjects[0], 'backpack')).toBe(false)
  })

  it('matchesCategory filters objects by category', () => {
    expect(matchesCategory(sampleObjects[0], 'Electronics')).toBe(true)
    expect(matchesCategory(sampleObjects[0], 'Clothing')).toBe(false)
    expect(matchesCategory(sampleObjects[0], 'All')).toBe(true)
  })

  it('filterObjects combines search and category filtering', () => {
    const results = filterObjects(sampleObjects, 'bedroom', 'Electronics')

    expect(results).toHaveLength(2)
    expect(results.map((item) => item.name)).toEqual([
      'Gaming Laptop',
      'Camera',
    ])
  })

  it('getUniqueLocations returns distinct non-empty locations', () => {
    const objects = [
      { location: 'Bedroom' },
      { location: 'Closet' },
      { location: 'Bedroom' },
      { location: '' },
      { location: 'Kitchen' },
    ]

    expect(getUniqueLocations(objects)).toEqual([
      'Bedroom',
      'Closet',
      'Kitchen',
    ])
  })
})