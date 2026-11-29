
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { showHome } from '../utils/navigation.js'

describe('showHome', () => {
  let setView
  let setSelectedObject
  let setEditingId

  beforeEach(() => {
    setView = vi.fn()
    setSelectedObject = vi.fn()
    setEditingId = vi.fn()
  })

  it('sets the current view to home', () => {
    showHome(setView, setSelectedObject, setEditingId)

    expect(setView).toHaveBeenCalledWith('home')
  })

  it('clears the selected object', () => {
    showHome(setView, setSelectedObject, setEditingId)

    expect(setSelectedObject).toHaveBeenCalledWith(null)
  })

  it('clears the editing ID', () => {
    showHome(setView, setSelectedObject, setEditingId)

    expect(setEditingId).toHaveBeenCalledWith(null)
  })

  it('calls each state setter exactly once', () => {
    showHome(setView, setSelectedObject, setEditingId)

    expect(setView).toHaveBeenCalledTimes(1)
    expect(setSelectedObject).toHaveBeenCalledTimes(1)
    expect(setEditingId).toHaveBeenCalledTimes(1)
  })
})
