import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveReminder } from '../reminderUtils.js'

function makeDependencies(overrides = {}) {
  return {
    event: { preventDefault: vi.fn() },
    reminderForm: {
      dueAt: '2099-12-31T12:00',
      message: 'Check the closet',
    },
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
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates a valid reminder', async () => {
    const dependencies = makeDependencies()

    const result = await saveReminder(dependencies)

    expect(result).toBe(true)
    expect(dependencies.event.preventDefault).toHaveBeenCalledOnce()
    expect(dependencies.api).toHaveBeenCalledOnce()

    const [endpoint, options] = dependencies.api.mock.calls[0]
    expect(endpoint).toBe('/api/reminders')
    expect(options.method).toBe('POST')

    const body = JSON.parse(options.body)
    expect(body.object_id).toBe(7)
    expect(body.message).toBe('Check the closet')
    expect(body.timezone).toBe('America/New_York')
    expect(Number.isNaN(new Date(body.due_at).getTime())).toBe(false)

    expect(dependencies.setNotice).toHaveBeenCalledWith('Reminder created successfully.')
    expect(dependencies.setReminderTarget).toHaveBeenCalledWith(null)
    expect(dependencies.setEditingReminder).toHaveBeenCalledWith(null)
    expect(dependencies.setError).toHaveBeenCalledWith('')
    expect(dependencies.loadReminders).toHaveBeenCalledOnce()
  })

  it('updates an existing reminder', async () => {
    const dependencies = makeDependencies({
      editingReminder: { id: 12 },
      reminderForm: { dueAt: '2099-12-31T12:00', message: 'Updated message' },
    })

    const result = await saveReminder(dependencies)

    expect(result).toBe(true)
    const [endpoint, options] = dependencies.api.mock.calls[0]
    expect(endpoint).toBe('/api/reminders/12')
    expect(options.method).toBe('PATCH')

    const body = JSON.parse(options.body)
    expect(body.message).toBe('Updated message')
    expect(body.timezone).toBe('America/New_York')
    expect(dependencies.setNotice).toHaveBeenCalledWith('Reminder updated.')
  })

  it('rejects a submission without a date', async () => {
    const dependencies = makeDependencies({
      reminderForm: { dueAt: '', message: 'Missing date' },
    })

    const result = await saveReminder(dependencies)

    expect(result).toBe(false)
    expect(dependencies.api).not.toHaveBeenCalled()
    expect(dependencies.setError).toHaveBeenCalledWith('Choose a reminder date and time.')
  })

  it('rejects a past date', async () => {
    const dependencies = makeDependencies({
      reminderForm: { dueAt: '2020-01-01T12:00', message: 'Past reminder' },
    })

    const result = await saveReminder(dependencies)

    expect(result).toBe(false)
    expect(dependencies.api).not.toHaveBeenCalled()
    expect(dependencies.setError).toHaveBeenCalledWith('Reminder time must be in the future.')
  })

  it('rejects an invalid date', async () => {
    const dependencies = makeDependencies({
      reminderForm: { dueAt: 'not-a-date', message: 'Invalid reminder' },
    })

    const result = await saveReminder(dependencies)

    expect(result).toBe(false)
    expect(dependencies.api).not.toHaveBeenCalled()
    expect(dependencies.setError).toHaveBeenCalledWith('Choose a valid date and time.')
  })

  it('handles an API error', async () => {
    const dependencies = makeDependencies({
      api: vi.fn().mockRejectedValue(new Error('Could not save reminder')),
    })

    const result = await saveReminder(dependencies)

    expect(result).toBe(false)
    expect(dependencies.setError).toHaveBeenCalledWith('Could not save reminder')
    expect(dependencies.setNotice).not.toHaveBeenCalled()
  })
})
