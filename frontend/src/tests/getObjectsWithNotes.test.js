import {describe, it, expect} from 'vitest'
import {getObjectsWithNotes} from '../utils/locationsAndNotes.js'

describe('getObjectsWithNotes', () => {
    it('returns objects with notes', () => {
        expect(getObjectsWithNotes([{notes: 'Spare keys'}])).toEqual([{notes: 'Spare keys'}])
    })

    it('ignores objects with empty notes', () => {
        expect(getObjectsWithNotes([{notes: ''}])).toEqual([])
    })

    it('Ignores objects with just spaces', () => {
        expect(getObjectsWithNotes([{notes: '  '}])).toEqual([])
    })

    it('returns an empty array when there are no objects', () => {
        expect(getObjectsWithNotes([])).toEqual([])
    })

    it('returns only objects with notes', () => {
        expect(getObjectsWithNotes([{notes: 'Spare keys'}, {notes: ''}, {notes: 'Cards'}])).toEqual([{notes: 'Spare keys'}, {notes: 'Cards'}])
    })


})