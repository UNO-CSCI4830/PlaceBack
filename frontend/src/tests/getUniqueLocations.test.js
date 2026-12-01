import {describe, it, expect} from 'vitest'
import { getUniqueLocations } from '../utils/locationsAndNotes.js'

describe('getUniqueLocations', () => {
    it('returns all unique locations', () => {
        expect(getUniqueLocations([{location: 'Kitchen'}, {location: 'Bedroom'}])).toEqual(['Kitchen', 'Bedroom'])
    })

    it('removes duplicate locations', () => {
        expect(getUniqueLocations([{ location: 'Kitchen' }, { location: 'Kitchen' }])).toEqual(['Kitchen'])
    })

    it('returns an empty array when there are no objects', () => {
        expect(getUniqueLocations([])).toEqual([])
    })

    it('removes extra spaces from locations', () => {
        expect(getUniqueLocations([{ location: ' Kitchen '}])).toEqual(['Kitchen'])
    })

    it('ignores empty locations', () => {
        expect(getUniqueLocations([{ location: '' }, { location: 'Kitchen' }, { location: ' '}])).toEqual(['Kitchen'])
    })
})