import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { readSavedObjects, writeSavedObjects } from './utils/storage.js'
import { getPageTitle, showHome } from './utils/navigation.js'

const categories = ['Electronics', 'Household', 'Documents', 'Clothing', 'Other']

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
  const [objects, setObjects] = useState(readSavedObjects)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [view, setView] = useState('home')
  const [editingId, setEditingId] = useState(null)
  const [selectedObject, setSelectedObject] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reminders, setReminders] = useState([])
  const [reminderTarget, setReminderTarget] = useState(null)
  const [editingReminder, setEditingReminder] = useState(null)
  const [reminderForm, setReminderForm] = useState({
    dueAt: toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)),
    message: '',
  })

  const [form, setForm] = useState({
    name: '',
    location: '',
    notes: '',
    category: 'Other',
    emoji: '📦',
  })

  useEffect(() => {
    if (!writeSavedObjects(objects)) {
      setNotice('Could not save to browser storage.')
    }
  }, [objects])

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

  async function loadReminders() {
    try {
      const reminderRows = await api('/api/reminders')
      setReminders(reminderRows)
      setError('')
    } catch (err) {
      setError(`Could not connect to the reminder service: ${err.message}`)
    }
  }

  useEffect(() => {
    loadReminders()
    const timer = window.setInterval(loadReminders, 15000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return

    const notifiedKey = 'placeback-notified-reminders'
    let notified = JSON.parse(localStorage.getItem(notifiedKey) || '[]')

    reminders.forEach((reminder) => {
      if (
        reminder.triggered_at &&
        !reminder.completed &&
        !reminder.is_read &&
        !notified.includes(reminder.id)
      ) {
        new Notification(reminder.object?.name ? `Reminder: ${reminder.object.name}` : 'PlaceBack reminder', {
          body: reminder.message || `Time to check ${reminder.object?.location || 'your saved object'}.`,
        })
        notified = [...notified, reminder.id]
      }
    })

    localStorage.setItem(notifiedKey, JSON.stringify(notified))
  }, [reminders])

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'default') return

    const askPermission = () => {
      Notification.requestPermission().catch(() => {})
      window.removeEventListener('pointerdown', askPermission)
    }
    window.addEventListener('pointerdown', askPermission, { once: true })
    return () => window.removeEventListener('pointerdown', askPermission)
  }, [])

  const unreadCount = reminders.filter((reminder) =>
    reminder.triggered_at && !reminder.completed && !reminder.is_read
  ).length

  const upcomingReminders = reminders
    .filter((reminder) => !reminder.completed && new Date(reminder.due_at).getTime() >= Date.now())
    .sort((a, b) => new Date(a.due_at) - new Date(b.due_at))

  const pastReminders = reminders
    .filter((reminder) => reminder.completed || new Date(reminder.due_at).getTime() < Date.now())
    .sort((a, b) => new Date(b.due_at) - new Date(a.due_at))

  const filteredObjects = useMemo(() => {
    const query = search.trim().toLowerCase()

    return objects.filter((item) => {
      const matchesSearch = [
        item.name,
        item.location,
        item.notes,
        item.category,
      ].some((value) => (value || '').toLowerCase().includes(query))

      const matchesCategory =
        categoryFilter === 'All' || item.category === categoryFilter

      return matchesSearch && matchesCategory
    })
  }, [objects, search, categoryFilter])

  function openAddForm() {
    setEditingId(null)
    setSelectedObject(null)
    setForm({
      name: '',
      location: '',
      notes: '',
      category: 'Other',
      emoji: '📦',
    })
    setNotice('')
    setView('form')
  }

  function openEditForm(item) {
    setEditingId(item.id)
    setSelectedObject(null)
    setForm({
      name: item.name,
      location: item.location,
      notes: item.notes,
      category: item.category,
      emoji: item.emoji || '📦',
    })
    setNotice('')
    setView('form')
  }

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  function saveObject(event) {
    event.preventDefault()

    const cleanObject = {
      ...form,
      name: form.name.trim(),
      location: form.location.trim(),
      notes: form.notes.trim(),
    }

    if (!cleanObject.name || !cleanObject.location) {
      setNotice('Please enter an object name and location.')
      return
    }

    if (editingId !== null) {
      setObjects((current) =>
        current.map((item) =>
          item.id === editingId ? { ...item, ...cleanObject } : item
        )
      )
      setNotice('Object updated successfully.')
    } else {
      setObjects((current) => [
        { ...cleanObject, id: Date.now(), updatedAt: 'Just added' },
        ...current,
      ])
      setNotice('Object added successfully.')
    }

    setSearch('')
    setCategoryFilter('All')
    setView('home')
    setEditingId(null)
  }

  function deleteObject(id) {
    const confirmed = window.confirm('Delete this object from PlaceBack?')
    if (!confirmed) return

    setObjects((current) => current.filter((item) => item.id !== id))
    setSelectedObject(null)
    setView('home')
    setNotice('Object deleted.')
  }

  function openReminder(object) {
    setEditingReminder(null)
    setReminderTarget(object)
    setReminderForm({
      dueAt: toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)),
      message: '',
    })
  }

  function openReminderEditor(reminder) {
    setEditingReminder(reminder)
    setReminderTarget(reminder.object)
    setReminderForm({
      dueAt: toLocalInputValue(new Date(reminder.due_at)),
      message: reminder.message || '',
    })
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
      await loadReminders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function deleteReminder(reminder) {
    if (!window.confirm('Cancel and delete this reminder?')) return
    try {
      await api(`/api/reminders/${reminder.id}`, { method: 'DELETE' })
      setNotice('Reminder deleted.')
      await loadReminders()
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
      await loadReminders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function markReminderRead(reminder) {
    if (reminder.is_read) return
    try {
      await api(`/api/reminders/${reminder.id}/read`, { method: 'POST' })
      await loadReminders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function readAllReminders() {
    try {
      await api('/api/reminders/read-all', { method: 'POST' })
      await loadReminders()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleShowHome = () => {
    showHome(setView, setSelectedObject, setEditingId)
  }

  const pageTitle = getPageTitle(view, editingId)

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={handleShowHome} aria-label="PlaceBack home">
          <span className="brand-icon">P</span>
          <span>
            <strong>PlaceBack</strong>
            <small>Find your things.</small>
          </span>
        </button>

        <p className="nav-label">WORKSPACE</p>

        <nav className="main-nav">
          <button
            className={`nav-item ${view === 'home' ? 'active' : ''}`}
            onClick={handleShowHome}
          >
            <span>⌂</span> Dashboard
          </button>
          <button
            className={`nav-item ${view === 'locations' ? 'active' : ''}`}
            onClick={() => {
              setSelectedObject(null)
              setView('locations')
            }}
          >
            <span>⌖</span> Locations
          </button>
          <button
            className={`nav-item ${view === 'reminders' ? 'active' : ''}`}
            onClick={() => {
              setSelectedObject(null)
              setView('reminders')
            }}
          >
            <span>▤</span> Notes & Reminders
            {unreadCount > 0 && <b className="nav-badge">{unreadCount}</b>}
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-icon">✦</span>
            <strong>Stay organized</strong>
            <p>Save where things belong so you can find them when you need them.</p>
          </div>
          <p className="sidebar-footer">PlaceBack · Sprint 1</p>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {pageTitle}</div>
          <div className="profile">
            <span className="profile-avatar">G</span>
            <span className="profile-name">My Workspace</span>
          </div>
        </header>

        <main className="page-content">
          {notice && (
            <div className="notice" role="status">
              <span>{notice}</span>
              <button onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
            </div>
          )}

          {error && (
            <div className="notice notice-error" role="alert">
              <span>{error}</span>
              <button onClick={() => setError('')} aria-label="Dismiss error">×</button>
            </div>
          )}

          {view === 'form' ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">YOUR COLLECTION</p>
                  <h1>{editingId !== null ? 'Edit your object' : 'Add a new object'}</h1>
                  <p className="page-subtitle">
                    Keep track of what it is and exactly where you put it.
                  </p>
                </div>
                <button className="button button-secondary" onClick={handleShowHome}>
                  ← Back to objects
                </button>
              </div>

              <form className="form-card" onSubmit={saveObject}>
                <div className="form-section-title">
                  <span className="form-section-icon">📦</span>
                  <div>
                    <h2>Object information</h2>
                    <p>Fields marked with * are required.</p>
                  </div>
                </div>

                <label className="field">
                  Object name *
                  <input
                    name="name"
                    value={form.name}
                    onChange={updateForm}
                    placeholder="e.g. Nintendo Switch"
                    required
                    autoFocus
                  />
                </label>

                <label className="field">
                  Where did you put it? *
                  <input
                    name="location"
                    value={form.location}
                    onChange={updateForm}
                    placeholder="e.g. Bedroom closet, top shelf"
                    required
                  />
                </label>

                <label className="field">
                  Category
                  <select name="category" value={form.category} onChange={updateForm}>
                    {categories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  Notes
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={updateForm}
                    placeholder="Add helpful details, or explain why you put it there..."
                    rows="4"
                  />
                </label>

                <label className="field">
                  Choose an icon
                  <select name="emoji" value={form.emoji} onChange={updateForm}>
                    <option value="📦">📦 Box</option>
                    <option value="🎮">🎮 Gaming</option>
                    <option value="🔑">🔑 Keys</option>
                    <option value="💻">💻 Electronics</option>
                    <option value="📄">📄 Documents</option>
                    <option value="👕">👕 Clothing</option>
                    <option value="🧰">🧰 Tools</option>
                    <option value="🎒">🎒 Bags</option>
                  </select>
                </label>

                <div className="form-actions">
                  <button type="button" className="button button-secondary" onClick={handleShowHome}>
                    Cancel
                  </button>
                  <button type="submit" className="button button-primary">
                    {editingId !== null ? 'Save Changes' : '＋ Save Object'}
                  </button>
                </div>
              </form>
            </>
          ) : view === 'details' && selectedObject ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">YOUR COLLECTION</p>
                  <h1>{selectedObject.name}</h1>
                  <p className="page-subtitle">Here are the details for your saved object.</p>
                </div>
                <button className="button button-secondary" onClick={handleShowHome}>← Back</button>
              </div>
              <section className="detail-card">
                <div className="detail-illustration">{selectedObject.emoji || '📦'}</div>
                <div className="detail-content">
                  <span className="category-pill">{selectedObject.category}</span>
                  <h2>{selectedObject.name}</h2>
                  <p className="detail-location">📍 {selectedObject.location}</p>
                  <h3>Notes</h3>
                  <p>{selectedObject.notes || 'No notes have been added yet.'}</p>
                  <div className="form-actions">
                    <button className="button button-secondary" onClick={() => openEditForm(selectedObject)}>
                      Edit object
                    </button>
                    <button className="button button-danger" onClick={() => deleteObject(selectedObject.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              </section>
            </>
          ) : view === 'locations' ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">YOUR SPACE</p>
                  <h1>My Locations</h1>
                  <p className="page-subtitle">See where your belongings are stored.</p>
                </div>
              </div>
              <section className="location-grid">
                {[...new Set(objects.map((item) => item.location.trim()).filter(Boolean))].map((location) => (
                  <button
                    className="location-card"
                    key={location}
                    onClick={() => {
                      setSearch(location)
                      setCategoryFilter('All')
                      setView('home')
                    }}
                  >
                    <span className="location-icon">📍</span>
                    <strong>{location}</strong>
                    <span>{objects.filter((item) => item.location.trim() === location).length} saved object(s)</span>
                  </button>
                ))}
                {objects.length === 0 && <p className="empty-state">Add an object to start building your locations.</p>}
              </section>
            </>
          ) : view === 'reminders' ? (
            <> 
              <div className="page-heading">
                <div>
                  <p className="eyebrow">DON'T FORGET</p>
                  <h1>Notes & Reminders</h1>
                  <p className="page-subtitle">Review scheduled reminders and notes saved with your belongings.</p>
                </div>
                {unreadCount > 0 && (
                  <button className="button button-secondary" onClick={readAllReminders}>Mark all read ({unreadCount})</button>
                )}
              </div>

              <section className="reminder-section">
                <h2>Upcoming <span>{upcomingReminders.length}</span></h2>
                {upcomingReminders.length ? upcomingReminders.map((reminder) => (
                  <ReminderRow
                    key={reminder.id}
                    reminder={reminder}
                    upcoming
                    onEdit={openReminderEditor}
                    onDelete={deleteReminder}
                    onComplete={completeReminder}
                    onRead={markReminderRead}
                  />
                )) : (
                  <div className="empty-state"><span>◷</span><h3>No upcoming reminders</h3><p>Use Set Reminder on any saved object.</p></div>
                )}
              </section>

              <section className="reminder-section">
                <h2>Past & completed <span>{pastReminders.length}</span></h2>
                {pastReminders.length ? pastReminders.map((reminder) => (
                  <ReminderRow
                    key={reminder.id}
                    reminder={reminder}
                    onDelete={deleteReminder}
                    onRead={markReminderRead}
                  />
                )) : <div className="empty-state"><span>✓</span><h3>No past reminders</h3></div>}
              </section>

              <section className="section-heading"><div><h2>Saved notes</h2><p>Notes attached to your objects.</p></div></section>
              <div className="notes-list">
                {objects.filter((item) => item.notes.trim()).map((item) => (
                  <button
                    className="note-row"
                    key={item.id}
                    onClick={() => {
                      setSelectedObject(item)
                      setView('details')
                    }}
                  >
                    <span className="note-icon">{item.emoji || '📦'}</span>
                    <span className="note-text">
                      <strong>{item.name}</strong>
                      <span>{item.notes}</span>
                    </span>
                    <span className="note-location">📍 {item.location}</span>
                  </button>
                ))}
                {objects.every((item) => !item.notes.trim()) && (
                  <p className="empty-state">No notes yet. Add an object with a note to see it here.</p>
                )}
              </div>
            </>
          ) : (
            <>
              <section className="welcome-banner">
                <div className="welcome-copy">
                  <span className="welcome-label">YOUR PERSONAL ORGANIZER</span>
                  <h1>Everything has a place.</h1>
                  <p>Keep track of your belongings and spend less time searching for them.</p>
                  <button className="button button-light" onClick={openAddForm}>
                    ＋ Add an object
                  </button>
                </div>
                <div className="welcome-art" aria-hidden="true">
                  <span className="art-spark spark-one">✦</span>
                  <span className="art-spark spark-two">✧</span>
                  <span className="art-box">📦</span>
                  <span className="art-pin">📍</span>
                </div>
              </section>

              <div className="section-heading">
                <div>
                  <h2>My Objects</h2>
                  <p>Your belongings, all in one place.</p>
                </div>
                <span className="object-count">{objects.length} {objects.length === 1 ? 'object' : 'objects'}</span>
              </div>

              <div className="toolbar">
                <div className="search-box">
                  <span>⌕</span>
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name, location, or notes..."
                    aria-label="Search objects"
                  />
                  {search && <button onClick={() => setSearch('')} aria-label="Clear search">×</button>}
                </div>
                <select
                  className="filter-select"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  aria-label="Filter by category"
                >
                  <option value="All">All categories</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>

              {filteredObjects.length > 0 ? (
                <div className="objects-grid">
                  {filteredObjects.map((item) => (
                    <article className="object-card" key={item.id}>
                      <button
                        className="object-art"
                        onClick={() => {
                          setSelectedObject(item)
                          setView('details')
                        }}
                        aria-label={`View ${item.name}`}
                      >
                        <span className="object-emoji">{item.emoji || '📦'}</span>
                        <span className="category-pill">{item.category}</span>
                      </button>
                      <div className="object-info">
                        <button
                          className="object-name"
                          onClick={() => {
                            setSelectedObject(item)
                            setView('details')
                          }}
                        >
                          {item.name}
                        </button>
                        <p className="object-location"><span>📍</span> {item.location}</p>
                        <p className="object-notes">{item.notes || 'No notes added.'}</p>
                        <div className="object-card-footer">
                          <span className="saved-label"><span>●</span> Saved in PlaceBack</span>
                          <span className="object-actions">
                            <button className="edit-link" onClick={() => openReminder(item)}>Set Reminder</button>
                            <button className="edit-link" onClick={() => openEditForm(item)}>Edit</button>
                          </span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <span>🔎</span>
                  <h3>{objects.length ? 'No matching objects' : 'Your collection starts here'}</h3>
                  <p>
                    {objects.length
                      ? 'Try another search or category.'
                      : 'Add your first object and record exactly where you put it.'}
                  </p>
                  {objects.length === 0 && (
                    <button className="button button-primary" onClick={openAddForm}>＋ Add your first object</button>
                  )}
                </div>
              )}
            </>
          )}
          <footer className="page-footer">PlaceBack · A little more organized, every day.</footer>
        </main>
      </div>

      {reminderTarget && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReminderTarget(null)
          }}
        >
          <form className="reminder-modal" onSubmit={saveReminder}>
            <div className="modal-heading">
              <div>
                <p className="eyebrow">{editingReminder ? 'EDIT REMINDER' : 'NEW REMINDER'}</p>
                <h2>{editingReminder ? 'Update reminder' : `Remind me about ${reminderTarget.name}`}</h2>
              </div>
              <button type="button" className="modal-close" onClick={() => setReminderTarget(null)} aria-label="Close reminder form">×</button>
            </div>
            <label className="field">
              Date and time
              <input
                type="datetime-local"
                value={reminderForm.dueAt}
                min={toLocalInputValue(new Date())}
                onChange={(event) => setReminderForm({ ...reminderForm, dueAt: event.target.value })}
                required
              />
            </label>
            <label className="field">
              Optional message
              <textarea
                rows="3"
                value={reminderForm.message}
                onChange={(event) => setReminderForm({ ...reminderForm, message: event.target.value })}
                placeholder="What would you like to remember?"
              />
            </label>
            <div className="form-actions">
              <button type="button" className="button button-secondary" onClick={() => setReminderTarget(null)}>Cancel</button>
              <button type="submit" className="button button-primary">{editingReminder ? 'Save Changes' : 'Create Reminder'}</button>
            </div>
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
      <div className="reminder-details">
        <div className="reminder-title">
          <strong>{reminder.object?.name || 'Saved object'}</strong>
          {unread && <span className="unread-pill">Unread</span>}
          {reminder.completed && <span className="completed-pill">Completed</span>}
        </div>
        <p>{reminder.message || 'Check the saved object.'}</p>
        <time>{formatDate(reminder.due_at)}</time>
      </div>
      <div className="reminder-actions">
        {upcoming && !reminder.completed && (
          <>
            <button className="edit-link" onClick={(event) => { event.stopPropagation(); onEdit(reminder) }}>Edit</button>
            <button className="edit-link complete-link" onClick={(event) => { event.stopPropagation(); onComplete(reminder) }}>Complete</button>
          </>
        )}
        <button className="edit-link delete-link" onClick={(event) => { event.stopPropagation(); onDelete(reminder) }}>Delete</button>
      </div>
    </article>
  )
}

export default App
