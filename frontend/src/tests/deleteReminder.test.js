import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteReminder } from '../reminderUtils.js'

describe('deleteReminder', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('successfully deletes a reminder', async () => {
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
    expect(api).toHaveBeenCalledOnce()
    expect(api).toHaveBeenCalledWith('/api/reminders/4', { method: 'DELETE' })
    expect(setNotice).toHaveBeenCalledWith('Reminder deleted.')
    expect(setError).not.toHaveBeenCalled()
    expect(loadReminders).toHaveBeenCalledOnce()
  })

  it('cancels deletion when confirmation is declined', async () => {
    const confirm = vi.fn().mockReturnValue(false)
    const api = vi.fn()

    const result = await deleteReminder({
      reminder: { id: 4 },
      api,
      setNotice: vi.fn(),
      setError: vi.fn(),
      loadReminders: vi.fn(),
      confirm,
    })

    expect(result).toBe(false)
    expect(confirm).toHaveBeenCalledWith('Cancel and delete this reminder?')
    expect(api).not.toHaveBeenCalled()
  })

  it('handles an API error', async () => {
    const setError = vi.fn()
    const setNotice = vi.fn()
    const loadReminders = vi.fn()

    const result = await deleteReminder({
      reminder: { id: 4 },
      api: vi.fn().mockRejectedValue(new Error('Could not delete reminder')),
      setNotice,
      setError,
      loadReminders,
      confirm: vi.fn().mockReturnValue(true),
    })

    expect(result).toBe(false)
    expect(setError).toHaveBeenCalledWith('Could not delete reminder')
    expect(setNotice).not.toHaveBeenCalled()
    expect(loadReminders).not.toHaveBeenCalled()
  })
})
