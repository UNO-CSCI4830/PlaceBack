import { describe, it, expect } from 'vitest'
import { countObjectsAtLocation } from '../utils/locationsAndNotes.js'

describe('countObjectsAtLocation', () => {
    it('counts objects at the specified location', () => {
        expect(countObjectsAtLocation([{ location: 'Kitchen' }, { location: 'Kitchen' }, { location: 'Bedroom' }], 'Kitchen' )).toBe(2)
    })

    it('returns zero when none of tthe locations match', () => {
        expect(countObjectsAtLocation([{ location: 'Bedroom' }], 'Kitchen' )).toBe(0)
    })

    it('returns zero when there are no objects', () => {
        expect(countObjectsAtLocation([], 'Kitchen' )).toBe(0)
    })

    it('ignores extra spaces in the stored locations', () => {
        expect(countObjectsAtLocation([{location: ' Kitchen ' }], 'Kitchen' )).toBe(1)
    })

    it('counts a single matching object', () => {
        expect(countObjectsAtLocation([{location: 'Kitchen' }], 'Kitchen' )).toBe(1)
    })


})