import { describe, it, expect, vi } from 'vitest'
import {
  saveReminder,
  deleteReminder,
  completeReminder,
  markReminderRead,
} from '../reminderUtils.js'

function makeSaveDependencies(overrides = {}) {
  return {
    event: { preventDefault: vi.fn() },
    reminderForm: { dueAt: '2099-12-31T12:00', message: 'Check the closet' },
    editingReminder: null,
    reminderTarget: { id: 7, name: 'Nintendo Switch' },
    api: vi.fn().mockResolvedValue({}),
    setReminderTarget: vi.fn(),
    setEditingReminder: vi.fn(),
    setNotice: vi.fn(),
    setError: vi.fn(),
    loadReminders: vi.fn().mockResolvedValue(undefined),
    timezone: () => 'America/New_York',
    now: () => new Date('2026-01-01T00:00:00Z').getTime(),
    ...overrides,
  }
}

describe('saveReminder', () => {
  it('creates a reminder and reloads reminders', async () => {
    const dependencies = makeSaveDependencies()

    const result = await saveReminder(dependencies)

    expect(result).toBe(true)
    expect(dependencies.event.preventDefault).toHaveBeenCalledOnce()
    expect(dependencies.api).toHaveBeenCalledWith('/api/reminders', expect.objectContaining({ method: 'POST' }))
    expect(dependencies.setNotice).toHaveBeenCalledWith('Reminder created successfully.')
    expect(dependencies.setReminderTarget).toHaveBeenCalledWith(null)
    expect(dependencies.loadReminders).toHaveBeenCalledOnce()
  })

  it('updates an existing reminder', async () => {
    const dependencies = makeSaveDependencies({ editingReminder: { id: 12 } })

    await saveReminder(dependencies)

    expect(dependencies.api).toHaveBeenCalledWith('/api/reminders/12', expect.objectContaining({ method: 'PATCH' }))
    expect(dependencies.setNotice).toHaveBeenCalledWith('Reminder updated.')
  })

  it('rejects a missing date', async () => {
    const dependencies = makeSaveDependencies({ reminderForm: { dueAt: '', message: '' } })

    await saveReminder(dependencies)

    expect(dependencies.api).not.toHaveBeenCalled()
    expect(dependencies.setError).toHaveBeenCalledWith('Choose a reminder date and time.')
  })

  it('rejects an invalid date', async () => {
    const dependencies = makeSaveDependencies({ reminderForm: { dueAt: 'not-a-date', message: '' } })

    await saveReminder(dependencies)

    expect(dependencies.api).not.toHaveBeenCalled()
    expect(dependencies.setError).toHaveBeenCalledWith('Choose a valid date and time.')
  })

  it('rejects a past date', async () => {
    const dependencies = makeSaveDependencies({ reminderForm: { dueAt: '2020-01-01T12:00', message: '' } })

    await saveReminder(dependencies)

    expect(dependencies.api).not.toHaveBeenCalled()
    expect(dependencies.setError).toHaveBeenCalledWith('Reminder time must be in the future.')
  })

  it('reports API errors', async () => {
    const dependencies = makeSaveDependencies({ api: vi.fn().mockRejectedValue(new Error('Save failed')) })

    const result = await saveReminder(dependencies)

    expect(result).toBe(false)
    expect(dependencies.setError).toHaveBeenCalledWith('Save failed')
  })
})

describe('deleteReminder', () => {
  it('deletes when confirmation succeeds', async () => {
    const api = vi.fn().mockResolvedValue({})
    const setNotice = vi.fn()
    const setError = vi.fn()
    const loadReminders = vi.fn().mockResolvedValue(undefined)

    const result = await deleteReminder({
      reminder: { id: 4 },
      api,
      setNotice,
      setError,
      loadReminders,
      confirm: vi.fn().mockReturnValue(true),
    })

    expect(result).toBe(true)
    expect(api).toHaveBeenCalledWith('/api/reminders/4', { method: 'DELETE' })
    expect(setNotice).toHaveBeenCalledWith('Reminder deleted.')
    expect(loadReminders).toHaveBeenCalledOnce()
  })

  it('does nothing when confirmation is cancelled', async () => {
    const api = vi.fn()

    const result = await deleteReminder({
      reminder: { id: 4 },
      api,
      setNotice: vi.fn(),
      setError: vi.fn(),
      loadReminders: vi.fn(),
      confirm: vi.fn().mockReturnValue(false),
    })

    expect(result).toBe(false)
    expect(api).not.toHaveBeenCalled()
  })
})

describe('completeReminder', () => {
  it('marks a reminder completed and read', async () => {
    const api = vi.fn().mockResolvedValue({})
    const setNotice = vi.fn()
    const setError = vi.fn()
    const loadReminders = vi.fn().mockResolvedValue(undefined)

    await completeReminder({ reminder: { id: 9 }, api, setNotice, setError, loadReminders })

    expect(api).toHaveBeenCalledWith('/api/reminders/9', expect.objectContaining({ method: 'PATCH' }))
    expect(setNotice).toHaveBeenCalledWith('Reminder marked as completed.')
    expect(loadReminders).toHaveBeenCalledOnce()
  })

  it('reports API errors', async () => {
    const setError = vi.fn()

    const result = await completeReminder({
      reminder: { id: 9 },
      api: vi.fn().mockRejectedValue(new Error('Complete failed')),
      setNotice: vi.fn(),
      setError,
      loadReminders: vi.fn(),
    })

    expect(result).toBe(false)
    expect(setError).toHaveBeenCalledWith('Complete failed')
  })
})

describe('markReminderRead', () => {
  it('marks an unread reminder as read', async () => {
    const api = vi.fn().mockResolvedValue({})
    const loadReminders = vi.fn().mockResolvedValue(undefined)

    const result = await markReminderRead({
      reminder: { id: 5, is_read: false },
      api,
      setError: vi.fn(),
      loadReminders,
    })

    expect(result).toBe(true)
    expect(api).toHaveBeenCalledWith('/api/reminders/5/read', { method: 'POST' })
    expect(loadReminders).toHaveBeenCalledOnce()
  })

  it('does not make an API request for an already-read reminder', async () => {
    const api = vi.fn()

    const result = await markReminderRead({
      reminder: { id: 5, is_read: true },
      api,
      setError: vi.fn(),
      loadReminders: vi.fn(),
    })

    expect(result).toBe(false)
    expect(api).not.toHaveBeenCalled()
  })
})
