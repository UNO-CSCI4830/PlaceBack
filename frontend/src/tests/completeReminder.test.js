import { beforeEach, describe, expect, it, vi } from 'vitest'
import { completeReminder } from '../reminderUtils.js'

describe('completeReminder', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('marks a reminder as completed and read', async () => {
    const api = vi.fn().mockResolvedValue({})
    const setNotice = vi.fn()
    const setError = vi.fn()
    const loadReminders = vi.fn().mockResolvedValue(undefined)

    const result = await completeReminder({
      reminder: { id: 9 },
      api,
      setNotice,
      setError,
      loadReminders,
    })

    expect(result).toBe(true)
    expect(api).toHaveBeenCalledOnce()
    expect(api).toHaveBeenCalledWith('/api/reminders/9', expect.objectContaining({
      method: 'PATCH',
    }))

    const [, options] = api.mock.calls[0]
    expect(JSON.parse(options.body)).toEqual({ completed: true, is_read: true })
    expect(setNotice).toHaveBeenCalledWith('Reminder marked as completed.')
    expect(setError).not.toHaveBeenCalled()
    expect(loadReminders).toHaveBeenCalledOnce()
  })

  it('handles an API error', async () => {
    const setNotice = vi.fn()
    const setError = vi.fn()
    const loadReminders = vi.fn()

    const result = await completeReminder({
      reminder: { id: 9 },
      api: vi.fn().mockRejectedValue(new Error('Could not complete reminder')),
      setNotice,
      setError,
      loadReminders,
    })

    expect(result).toBe(false)
    expect(setError).toHaveBeenCalledWith('Could not complete reminder')
    expect(setNotice).not.toHaveBeenCalled()
    expect(loadReminders).not.toHaveBeenCalled()
  })
})
