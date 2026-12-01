import {describe, it, expect} from 'vitest'
import { hasNoNotes } from '../utils/locationsAndNotes.js'

describe('hasNoNotes', () => {
    it('returns true when all notes are empty', () => {
        expect(hasNoNotes([{notes: ''}, {notes: ''}])).toBe(true)
    })

    it('returns false when one object has notes', () => {
        expect(hasNoNotes([{notes: ''}, {notes: 'Keys'}])).toBe(false)
    })

    it('returns false when all objects have notes ', () => {
        expect(hasNoNotes([{notes: 'Keys'}, {notes: 'Cards'}])).toBe(false)
    })

    it('returns true when notes contain only spaces', () => {
        expect(hasNoNotes([{notes: '  '}])).toBe(true)
    })

    it('returns true when there are no objects', () => {
        expect(hasNoNotes([])).toBe(true)
    })

})