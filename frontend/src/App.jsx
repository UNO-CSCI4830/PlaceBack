import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

function formatDate(dateString) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString))
}

function toLocalInputValue(date) {
  const offset = date.getTimezoneOffset() * 60 * 1000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function App() {
  const [activeView, setActiveView] = useState('objects')
  const [objects, setObjects] = useState([])
  const [reminders, setReminders] = useState([])
  const [search, setSearch] = useState('')
  const [showAddObject, setShowAddObject] = useState(false)
  const [reminderTarget, setReminderTarget] = useState(null)
  const [editingReminder, setEditingReminder] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [objectForm, setObjectForm] = useState({ name: '', location: '', notes: '', category: 'General', emoji: '📦' })
  const [reminderForm, setReminderForm] = useState({ dueAt: toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)), message: '' })

  async function api(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      throw new Error(body.error || 'Something went wrong.')
    }
    if (response.status === 204) return null
    return response.json()
  }

  async function loadData() {
    try {
      const [objectRows, reminderRows] = await Promise.all([
        api('/api/objects'),
        api('/api/reminders'),
      ])
      setObjects(objectRows)
      setReminders(reminderRows)
      setError('')
    } catch (err) {
      setError(`Could not connect to the PlaceBack backend: ${err.message}`)
    }
  }

  useEffect(() => {
    loadData()
    const timer = window.setInterval(loadData, 15000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const browserPermissionNeeded = 'Notification' in window && Notification.permission === 'default'
    if (!browserPermissionNeeded) return

    const askPermission = () => {
      Notification.requestPermission().catch(() => {})
      window.removeEventListener('pointerdown', askPermission)
    }
    window.addEventListener('pointerdown', askPermission, { once: true })
    return () => window.removeEventListener('pointerdown', askPermission)
  }, [])

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    const notifiedKey = 'placeback-notified-reminders'
    let notified = JSON.parse(localStorage.getItem(notifiedKey) || '[]')

    reminders.forEach((reminder) => {
      if (reminder.triggered_at && !reminder.completed && !reminder.is_read && !notified.includes(reminder.id)) {
        const title = reminder.object?.name ? `Reminder: ${reminder.object.name}` : 'PlaceBack reminder'
        new Notification(title, {
          body: reminder.message || `Time to check ${reminder.object?.location || 'your saved object'}.`,
        })
        notified = [...notified, reminder.id]
      }
    })
    localStorage.setItem(notifiedKey, JSON.stringify(notified))
  }, [reminders])

  const unreadCount = reminders.filter((reminder) => reminder.triggered_at && !reminder.completed && !reminder.is_read).length
  const filteredObjects = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return objects
    return objects.filter((object) =>
      [object.name, object.location, object.notes, object.category].some((value) =>
        String(value || '').toLowerCase().includes(term)
      )
    )
  }, [objects, search])

  const upcomingReminders = reminders
    .filter((reminder) => !reminder.completed && new Date(reminder.due_at).getTime() >= Date.now())
    .sort((a, b) => new Date(a.due_at) - new Date(b.due_at))
  const pastReminders = reminders
    .filter((reminder) => reminder.completed || new Date(reminder.due_at).getTime() < Date.now())
    .sort((a, b) => new Date(b.due_at) - new Date(a.due_at))

  async function addObject(event) {
    event.preventDefault()
    try {
      await api('/api/objects', { method: 'POST', body: JSON.stringify(objectForm) })
      setObjectForm({ name: '', location: '', notes: '', category: 'General', emoji: '📦' })
      setShowAddObject(false)
      setNotice('Object saved successfully.')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  function openReminder(object) {
    setEditingReminder(null)
    setReminderTarget(object)
    setReminderForm({ dueAt: toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)), message: '' })
  }

  function openReminderEditor(reminder) {
    setEditingReminder(reminder)
    setReminderTarget(reminder.object)
    setReminderForm({ dueAt: toLocalInputValue(new Date(reminder.due_at)), message: reminder.message || '' })
  }

  async function saveReminder(event) {
    event.preventDefault()
    if (!reminderForm.dueAt) {
      setError('Choose a reminder date and time.')
      return
    }

    const dueDate = new Date(reminderForm.dueAt)
    if (dueDate.getTime() <= Date.now()) {
      setError('Reminder time must be in the future.')
      return
    }

    try {
      if (editingReminder) {
        await api(`/api/reminders/${editingReminder.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            due_at: dueDate.toISOString(),
            message: reminderForm.message,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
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
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        })
        setNotice('Reminder created successfully.')
      }
      setReminderTarget(null)
      setEditingReminder(null)
      setError('')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  async function deleteReminder(reminder) {
    if (!window.confirm('Cancel and delete this reminder?')) return
    try {
      await api(`/api/reminders/${reminder.id}`, { method: 'DELETE' })
      setNotice('Reminder deleted.')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  async function completeReminder(reminder) {
    try {
      await api(`/api/reminders/${reminder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: true, is_read: true }),
      })
      setNotice('Reminder marked as completed.')
      await loadData()
    } catch (err) {
      setError(err.message)
    }
  }

  async function markReminderRead(reminder) {
    if (!reminder.is_read) {
      await api(`/api/reminders/${reminder.id}/read`, { method: 'POST' })
      await loadData()
    }
  }

  async function readAll() {
    await api('/api/reminders/read-all', { method: 'POST' })
    await loadData()
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setActiveView('objects')}>
          <span className="brand-icon">P</span>
          <span><strong>PlaceBack</strong><small>Object Memory</small></span>
        </button>
        <p className="nav-label">MAIN MENU</p>
        <nav className="main-nav">
          <button className={`nav-item ${activeView === 'objects' ? 'active' : ''}`} onClick={() => setActiveView('objects')}>
            <span>▦</span> My Objects
          </button>
          <button className={`nav-item ${activeView === 'reminders' ? 'active' : ''}`} onClick={() => setActiveView('reminders')}>
            <span>◷</span> Reminders
            {unreadCount > 0 && <b className="nav-badge">{unreadCount}</b>}
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><span className="tip-icon">✦</span><strong>Quick tip</strong><p>Set reminders to return to objects without relying on memory.</p></div>
          <p className="sidebar-footer">PlaceBack · 2026</p>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">PlaceBack <span>/</span> {activeView === 'objects' ? 'My Objects' : 'Reminders'}</div>
          <div className="profile"><span className="profile-avatar">H</span><span className="profile-name">PlaceBack User</span></div>
        </header>

        <main className="page-content">
          {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice('')}>×</button></div>}
          {error && <div className="notice notice-error"><span>{error}</span><button onClick={() => setError('')}>×</button></div>}

          {activeView === 'objects' && (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">YOUR COLLECTION</p><h1>My Objects</h1><p className="page-subtitle">Everything you saved and where you put it.</p></div>
                <button className="button button-primary" onClick={() => setShowAddObject(true)}>＋ Add Object</button>
              </div>

              {showAddObject && (
                <form className="form-card add-object-form" onSubmit={addObject}>
                  <div className="form-section-title"><span className="form-section-icon">📦</span><div><h2>Add a saved object</h2><p>Record where this item belongs</p></div></div>
                  <label className="field">Object name<input value={objectForm.name} onChange={(event) => setObjectForm({ ...objectForm, name: event.target.value })} placeholder="What did you put away?" required /></label>
                  <label className="field">Location<input value={objectForm.location} onChange={(event) => setObjectForm({ ...objectForm, location: event.target.value })} placeholder="Where did you put it?" required /></label>
                  <label className="field">Notes<textarea value={objectForm.notes} onChange={(event) => setObjectForm({ ...objectForm, notes: event.target.value })} placeholder="Why did you put it there?" rows="4" /></label>
                  <label className="field">Icon<input value={objectForm.emoji} onChange={(event) => setObjectForm({ ...objectForm, emoji: event.target.value || '📦' })} maxLength="4" /></label>
                  <div className="form-actions"><button type="button" className="button button-secondary" onClick={() => setShowAddObject(false)}>Cancel</button><button className="button button-primary" type="submit">Save Object</button></div>
                </form>
              )}

              {!showAddObject && (
                <>
                  <div className="toolbar"><div className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your objects..." /></div></div>
                  {filteredObjects.length ? (
                    <div className="objects-grid">
                      {filteredObjects.map((object) => (
                        <article className="object-card" key={object.id}>
                          <div className="object-art"><span className="category-pill">{object.category}</span><span className="object-emoji">{object.emoji}</span></div>
                          <div className="object-info">
                            <button className="object-name">{object.name}</button>
                            <p className="object-location">📍 {object.location}</p>
                            <p className="object-notes">{object.notes || 'No notes added.'}</p>
                            <div className="object-card-footer"><span className="saved-label"><span>●</span> Saved</span><button className="edit-link" onClick={() => openReminder(object)}>◷ Set Reminder</button></div>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state"><span>🔎</span><h3>No objects found</h3><p>Try another search or add a new object.</p></div>
                  )}
                </>
              )}
            </>
          )}

          {activeView === 'reminders' && (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">NOTIFICATIONS</p><h1>Reminders</h1><p className="page-subtitle">View, edit, complete, or cancel your reminders.</p></div>
                {unreadCount > 0 && <button className="button button-secondary" onClick={readAll}>Mark all read ({unreadCount})</button>}
              </div>

              <section className="reminder-section">
                <h2>Upcoming <span>{upcomingReminders.length}</span></h2>
                {upcomingReminders.length ? upcomingReminders.map((reminder) => (
                  <ReminderRow key={reminder.id} reminder={reminder} upcoming onEdit={openReminderEditor} onDelete={deleteReminder} onComplete={completeReminder} onRead={markReminderRead} />
                )) : <div className="empty-state"><span>◷</span><h3>No upcoming reminders</h3><p>Set a reminder from any saved object.</p></div>}
              </section>

              <section className="reminder-section">
                <h2>Past & completed <span>{pastReminders.length}</span></h2>
                {pastReminders.length ? pastReminders.map((reminder) => (
                  <ReminderRow key={reminder.id} reminder={reminder} onDelete={deleteReminder} onRead={markReminderRead} />
                )) : <div className="empty-state"><span>✓</span><h3>No past reminders</h3></div>}
              </section>
            </>
          )}
        </main>
      </div>

      {reminderTarget && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setReminderTarget(null)}>
          <form className="reminder-modal" onSubmit={saveReminder}>
            <div className="modal-heading"><div><p className="eyebrow">{editingReminder ? 'EDIT REMINDER' : 'NEW REMINDER'}</p><h2>{editingReminder ? 'Update reminder' : `Remind me about ${reminderTarget.name}`}</h2></div><button type="button" className="modal-close" onClick={() => setReminderTarget(null)}>×</button></div>
            <label className="field">Date and time<input type="datetime-local" value={reminderForm.dueAt} min={toLocalInputValue(new Date())} onChange={(event) => setReminderForm({ ...reminderForm, dueAt: event.target.value })} required /></label>
            <label className="field">Optional message<textarea rows="3" value={reminderForm.message} onChange={(event) => setReminderForm({ ...reminderForm, message: event.target.value })} placeholder="What would you like to remember?" /></label>
            <div className="form-actions"><button type="button" className="button button-secondary" onClick={() => setReminderTarget(null)}>Cancel</button><button type="submit" className="button button-primary">{editingReminder ? 'Save Changes' : 'Create Reminder'}</button></div>
          </form>
        </div>
      )}
    </div>
  )
}

function ReminderRow({ reminder, upcoming = false, onEdit, onDelete, onComplete, onRead }) {
  const unread = reminder.triggered_at && !reminder.completed && !reminder.is_read
  return (
    <article className={`reminder-row ${unread ? 'reminder-unread' : ''}`} onClick={() => unread && onRead(reminder)}>
      <div className="reminder-icon">{reminder.completed ? '✓' : reminder.object?.emoji || '◷'}</div>
      <div className="reminder-details"><div className="reminder-title"><strong>{reminder.object?.name || 'Saved object'}</strong>{unread && <span className="unread-pill">Unread</span>} {reminder.completed && <span className="completed-pill">Completed</span>}</div><p>{reminder.message || 'Check the saved object.'}</p><time>{formatDate(reminder.due_at)}</time></div>
      <div className="reminder-actions">
        {upcoming && !reminder.completed && <><button className="edit-link" onClick={(event) => { event.stopPropagation(); onEdit(reminder) }}>Edit</button><button className="edit-link complete-link" onClick={(event) => { event.stopPropagation(); onComplete(reminder) }}>Complete</button></>}
        <button className="edit-link delete-link" onClick={(event) => { event.stopPropagation(); onDelete(reminder) }}>Delete</button>
      </div>
    </article>
  )
}

export default App