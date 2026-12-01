import { beforeEach, describe, expect, it, vi } from 'vitest'
import { markReminderRead } from '../reminderUtils.js'

describe('markReminderRead', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('marks an unread reminder as read', async () => {
    const api = vi.fn().mockResolvedValue({})
    const setError = vi.fn()
    const loadReminders = vi.fn().mockResolvedValue(undefined)

    const result = await markReminderRead({
      reminder: { id: 5, is_read: false },
      api,
      setError,
      loadReminders,
    })

    expect(result).toBe(true)
    expect(api).toHaveBeenCalledOnce()
    expect(api).toHaveBeenCalledWith('/api/reminders/5/read', { method: 'POST' })
    expect(setError).not.toHaveBeenCalled()
    expect(loadReminders).toHaveBeenCalledOnce()
  })

  it('does not request the API for an already-read reminder', async () => {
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

  it('handles an API error', async () => {
    const setError = vi.fn()
    const loadReminders = vi.fn()

    const result = await markReminderRead({
      reminder: { id: 5, is_read: false },
      api: vi.fn().mockRejectedValue(new Error('Could not mark reminder as read')),
      setError,
      loadReminders,
    })

    expect(result).toBe(false)
    expect(setError).toHaveBeenCalledWith('Could not mark reminder as read')
    expect(loadReminders).not.toHaveBeenCalled()
  })
})
