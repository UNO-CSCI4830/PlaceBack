export async function saveReminder({
  event,
  reminderForm,
  editingReminder,
  reminderTarget,
  api,
  setReminderTarget,
  setEditingReminder,
  setNotice,
  setError,
  loadReminders,
  now = Date.now,
  timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
}) {
  event?.preventDefault()

  if (!reminderForm.dueAt) {
    setError('Choose a reminder date and time.')
    return false
  }

  const dueDate = new Date(reminderForm.dueAt)
  if (Number.isNaN(dueDate.getTime())) {
    setError('Choose a valid date and time.')
    return false
  }
  if (dueDate.getTime() <= now()) {
    setError('Reminder time must be in the future.')
    return false
  }

  try {
    if (editingReminder) {
      await api(`/api/reminders/${editingReminder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          due_at: dueDate.toISOString(),
          message: reminderForm.message,
          timezone: timezone(),
        }),
      })
      setNotice('Reminder updated.')
    } else {
      await api('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          object_id: reminderTarget.id,
          due_at: dueDate.toISOString(),
          message: reminderForm.message,
          timezone: timezone(),
        }),
      })
      setNotice('Reminder created successfully.')
    }

    setReminderTarget(null)
    setEditingReminder(null)
    setError('')
    await loadReminders()
    return true
  } catch (error) {
    setError(error.message)
    return false
  }
}

export async function deleteReminder({
  reminder,
  api,
  setNotice,
  setError,
  loadReminders,
  confirm = (message) => window.confirm(message),
}) {
  if (!confirm('Cancel and delete this reminder?')) return false

  try {
    await api(`/api/reminders/${reminder.id}`, { method: 'DELETE' })
    setNotice('Reminder deleted.')
    await loadReminders()
    return true
  } catch (error) {
    setError(error.message)
    return false
  }
}

export async function completeReminder({
  reminder,
  api,
  setNotice,
  setError,
  loadReminders,
}) {
  try {
    await api(`/api/reminders/${reminder.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed: true, is_read: true }),
    })
    setNotice('Reminder marked as completed.')
    await loadReminders()
    return true
  } catch (error) {
    setError(error.message)
    return false
  }
}

export async function markReminderRead({
  reminder,
  api,
  setError,
  loadReminders,
}) {
  if (reminder.is_read) return false

  try {
    await api(`/api/reminders/${reminder.id}/read`, { method: 'POST' })
    await loadReminders()
    return true
  } catch (error) {
    setError(error.message)
    return false
  }
}
