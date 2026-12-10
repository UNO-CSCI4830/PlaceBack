import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import './App.css'
import { api as requestApi } from './utils/api.js'
import {
  getPageTitle,
  showHome,
  getViewFromHash,
  getHashFromView,
} from './utils/navigation.js'
import {
  saveReminder as saveReminderUtil,
  deleteReminder as deleteReminderUtil,
  completeReminder as completeReminderUtil,
  markReminderRead as markReminderReadUtil,
} from './reminderUtils.js'

const categories = ['Electronics', 'Household', 'Documents', 'Clothing', 'Other']
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_IMAGE_BYTES = 4 * 1024 * 1024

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

function ObjectVisual({ item, className = 'object-photo' }) {
  if (item?.image_path) {
    return <img src={item.image_path} alt={item.name} className={className} />
  }

  return item?.emoji || '📦'
}

function Dashboard({
  user,
  onLogout,
  onSessionExpired,
  loggingOut,
  sessionError,
}) {
  const [objects, setObjects] = useState([])
  const [objectsLoading, setObjectsLoading] = useState(true)
  const [objectsError, setObjectsError] = useState('')
  const [savingObject, setSavingObject] = useState(false)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [view, setViewState] = useState(() => getViewFromHash(window.location.hash))
  const [editingId, setEditingId] = useState(null)
  const [selectedObject, setSelectedObject] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reminders, setReminders] = useState([])
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const requestController = useRef(null)
  const reminderRequestId = useRef(0)
  const notifiedReminders = useRef(new Set())
  const [reminderTarget, setReminderTarget] = useState(null)
  const [editingReminder, setEditingReminder] = useState(null)
  const [reminderForm, setReminderForm] = useState({
    dueAt: '',
    message: '',
  })

  const [form, setForm] = useState({
    name: '',
    location: '',
    notes: '',
    category: 'Other',
    emoji: '📦',
    imageData: '',
    imagePreview: '',
    removeImage: false,
  })

  useEffect(() => {
    const controller = new AbortController()
    requestController.current = controller

    return () => {
      controller.abort()
    }
  }, [])

  const api = useCallback(async (path, options = {}) => {
    const controller = requestController.current

    if (!controller || controller.signal.aborted) {
      throw new DOMException('Request cancelled.', 'AbortError')
    }

    try {
      return await requestApi(path, {
        ...options,
        signal: controller.signal,
      })
    } catch (err) {
      if (!controller.signal.aborted && err.status === 401) {
        onSessionExpired()
      }

      throw err
    }
  }, [onSessionExpired])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function loadObjects() {
      try {
        const rows = await requestApi('/api/objects', {
          signal: controller.signal,
        })

        if (active) {
          setObjects(rows)
          setObjectsError('')
        }
      } catch (err) {
        if (!active) return

        if (err.status === 401) {
          onSessionExpired()
        } else {
          setObjectsError(
            `Could not load saved objects: ${err.message}`
          )
        }
      } finally {
        if (active) {
          setObjectsLoading(false)
        }
      }
    }

    loadObjects()

    return () => {
      active = false
      controller.abort()
    }
  }, [onSessionExpired])

  const loadReminders = useCallback(async () => {
    const controller = requestController.current

    if (!controller || controller.signal.aborted) return

    const requestId = ++reminderRequestId.current

    try {
      const reminderRows = await api('/api/reminders')

      if (
        controller.signal.aborted ||
        requestId !== reminderRequestId.current
      ) {
        return
      }

      setReminders(reminderRows)
      setError('')
    } catch (err) {
      if (
        controller.signal.aborted ||
        requestId !== reminderRequestId.current ||
        err.name === 'AbortError' ||
        err.status === 401
      ) {
        return
      }

      setError(
        `Could not connect to the reminder service: ${err.message}`
      )
    }
  }, [api])

  useEffect(() => {
    const refreshReminders = () => {
      setCurrentTime(Date.now())
      void loadReminders()
    }

    const initialTimer = window.setTimeout(refreshReminders, 0)
    const timer = window.setInterval(refreshReminders, 15000)

    return () => {
      window.clearTimeout(initialTimer)
      window.clearInterval(timer)
    }
  }, [loadReminders])

  useEffect(() => {
    if (
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return
    }

    reminders.forEach((reminder) => {
      if (
        reminder.triggered_at &&
        !reminder.completed &&
        !reminder.is_read &&
        !notifiedReminders.current.has(reminder.id)
      ) {
        try {
          new Notification('PlaceBack reminder', {
            body: 'You have a reminder waiting in PlaceBack.',
          })

          notifiedReminders.current.add(reminder.id)
        } catch {
          // In-app reminders remain available if desktop
          // notifications are unsupported or unavailable.
        }
      }
    })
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
    .filter((reminder) =>
      !reminder.completed &&
      new Date(reminder.due_at).getTime() >= currentTime
    )
    .sort((a, b) => new Date(a.due_at) - new Date(b.due_at))

  const pastReminders = reminders
    .filter((reminder) =>
      reminder.completed ||
      new Date(reminder.due_at).getTime() < currentTime
    )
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
      imageData: '',
      imagePreview: '',
      removeImage: false,
    })
    setNotice('')
    setObjectsError('')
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
      imageData: '',
      imagePreview: item.image_path || '',
      removeImage: false,
    })
    setNotice('')
    setObjectsError('')
    setView('form')
  }

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0]
    if (!file) return

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setNotice('Please choose a PNG, JPEG, WebP, or GIF image.')
      event.target.value = ''
      return
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setNotice('Image must be 4 MB or smaller.')
      event.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      setForm((current) => ({
        ...current,
        imageData: result,
        imagePreview: result,
        removeImage: false,
      }))
      setNotice('')
    }
    reader.readAsDataURL(file)
  }

  function handleRemoveImage() {
    setForm((current) => ({
      ...current,
      imageData: '',
      imagePreview: '',
      removeImage: true,
    }))
  }

  async function saveObject(event) {
    event.preventDefault()

    if (savingObject || objectsLoading) return

    const cleanObject = {
      name: form.name.trim(),
      location: form.location.trim(),
      notes: form.notes.trim(),
      category: form.category,
      emoji: form.emoji,
      ...(form.imageData ? { image_data: form.imageData } : {}),
      ...(editingId !== null && form.removeImage ? { remove_image: true } : {}),
    }

    if (!cleanObject.name || !cleanObject.location) {
      setNotice('Please enter an object name and location.')
      return
    }

    setSavingObject(true)
    setObjectsError('')
    setNotice('')

    try {
      if (editingId !== null) {
        const updatedObject = await api(`/api/objects/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(cleanObject),
        })

        setObjects((current) =>
          current.map((item) =>
            item.id === editingId ? updatedObject : item
          )
        )

        setNotice('Object updated successfully.')
        await loadReminders()
      } else {
        const newObject = await api('/api/objects', {
          method: 'POST',
          body: JSON.stringify(cleanObject),
        })

        setObjects((current) => [newObject, ...current])
        setNotice('Object added successfully.')
      }

      setSearch('')
      setCategoryFilter('All')
      setView('home')
      setEditingId(null)
    } catch (err) {
      if (err.status !== 401) {
        setObjectsError(`Could not save object: ${err.message}`)
      }
    } finally {
      setSavingObject(false)
    }
  }

  async function deleteObject(id) {
    if (savingObject || objectsLoading) return

    const confirmed = window.confirm(
      'Delete this object from PlaceBack?'
    )

    if (!confirmed) return

    setSavingObject(true)
    setObjectsError('')
    setNotice('')

    try {
      await api(`/api/objects/${id}`, {
        method: 'DELETE',
      })

      setObjects((current) =>
        current.filter((item) => item.id !== id)
      )

      setSelectedObject(null)
      setView('home')
      setNotice('Object deleted.')

      await loadReminders()
    } catch (err) {
      if (err.status !== 401) {
        setObjectsError(`Could not delete object: ${err.message}`)
      }
    } finally {
      setSavingObject(false)
    }
  }

  function openReminder(object, now) {
    setEditingReminder(null)
    setReminderTarget(object)
    setReminderForm({
      dueAt: toLocalInputValue(new Date(now + 60 * 60 * 1000)),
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
    return saveReminderUtil({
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
    })
  }

  async function deleteReminder(reminder) {
    return deleteReminderUtil({
      reminder,
      api,
      setNotice,
      setError,
      loadReminders,
    })
  }

  async function completeReminder(reminder) {
    return completeReminderUtil({
      reminder,
      api,
      setNotice,
      setError,
      loadReminders,
    })
  }

  async function markReminderRead(reminder) {
    return markReminderReadUtil({
      reminder,
      api,
      setError,
      loadReminders,
    })
  }

  async function readAllReminders() {
    try {
      await api('/api/reminders/read-all', {
        method: 'POST',
      })

      setError('')
      await loadReminders()
    } catch (err) {
      if (err.status !== 401 && err.name !== 'AbortError') {
        setError(
          `Could not mark reminders as read: ${err.message}`
        )
      }
    }
  }

  const setView = useCallback((nextView) => {
    const hash = getHashFromView(nextView)

    if (hash && window.location.hash !== hash) {
      window.history.pushState(null, '', hash)
    }

    setViewState(nextView)
  }, [])

  useEffect(() => {
    function syncViewFromUrl() {
      setViewState(getViewFromHash(window.location.hash))
      setSelectedObject(null)
      setEditingId(null)
      setReminderTarget(null)
      setEditingReminder(null)
    }

    window.addEventListener('popstate', syncViewFromUrl)
    window.addEventListener('hashchange', syncViewFromUrl)

    return () => {
      window.removeEventListener('popstate', syncViewFromUrl)
      window.removeEventListener('hashchange', syncViewFromUrl)
    }
  }, [])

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
            <span className="profile-avatar">
              {user.name.trim().charAt(0).toUpperCase() || 'U'}
            </span>

            <span className="profile-name">{user.name}</span>

            <button
              type="button"
              className="button button-secondary"
              onClick={onLogout}
              disabled={loggingOut || savingObject}
            >
              {loggingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </header>

        <main className="page-content">
          {sessionError && (
            <div className="notice notice-error" role="alert">
              <span>{sessionError}</span>
            </div>
          )}
          {objectsLoading && (
            <div className="notice" role="status">
              <span>Loading your saved objects...</span>
            </div>
          )}

          {objectsError && (
            <div className="notice notice-error" role="alert">
              <span>{objectsError}</span>
              <button
                onClick={() => setObjectsError('')}
                aria-label="Dismiss object error"
              >
                ×
              </button>
            </div>
          )}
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
                  Photo (optional, max 4 MB)
                  <input
                    type="file"
                    name="image"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleImageChange}
                  />
                </label>

                {form.imagePreview && (
                  <div className="image-preview-box">
                    <img
                      src={form.imagePreview}
                      alt="Selected object preview"
                      className="image-preview-thumb"
                    />
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={handleRemoveImage}
                    >
                      Remove photo
                    </button>
                  </div>
                )}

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
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={savingObject || objectsLoading}
                  >
                    {savingObject
                      ? 'Saving...'
                      : editingId !== null
                        ? 'Save changes'
                        : 'Save object'}
                  </button>

                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={handleShowHome}
                    disabled={savingObject}
                  >
                    Cancel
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
                <div className="detail-illustration">
                  <ObjectVisual item={selectedObject} className="detail-photo" />
                </div>
                <div className="detail-content">
                  <span className="category-pill">{selectedObject.category}</span>
                  <h2>{selectedObject.name}</h2>
                  <p className="detail-location">📍 {selectedObject.location}</p>
                  <h3>Notes</h3>
                  <p>{selectedObject.notes || 'No notes have been added yet.'}</p>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => openEditForm(selectedObject)}
                      disabled={savingObject || objectsLoading}
                    >
                      Edit object
                    </button>

                    <button
                      type="button"
                      className="button button-danger"
                      onClick={() => deleteObject(selectedObject.id)}
                      disabled={savingObject || objectsLoading}
                    >
                      {savingObject ? 'Deleting...' : 'Delete'}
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
                    <span className="note-icon">
                      <ObjectVisual item={item} className="note-photo" />
                    </span>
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
                    id="object-search"
                    name="search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name, location, or notes..."
                    aria-label="Search objects"
                  />
                  {search && <button onClick={() => setSearch('')} aria-label="Clear search">×</button>}
                </div>
                <select
                  id="object-category-filter"
                  name="categoryFilter"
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
                        <span className={item.image_path ? 'object-art-media' : 'object-emoji'}>
                          <ObjectVisual item={item} className="object-photo" />
                        </span>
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
                            <button
                              className="edit-link"
                              onClick={() => openReminder(item, Date.now())}
                            >
                              Set Reminder
                            </button>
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
            <label className="field" htmlFor="reminder-due-at">
              Date and time
              <input
                id="reminder-due-at"
                name="dueAt"
                type="datetime-local"
                value={reminderForm.dueAt}
                min={toLocalInputValue(new Date())}
                onChange={(event) => setReminderForm({ ...reminderForm, dueAt: event.target.value })}
                required
              />
            </label>
            <label className="field" htmlFor="reminder-message">
              Optional message
              <textarea
                id="reminder-message"
                name="message"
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
      <div className="reminder-icon">
        {reminder.completed ? (
          '✓'
        ) : reminder.object?.image_path ? (
          <img
            src={reminder.object.image_path}
            alt={reminder.object.name}
            className="reminder-photo"
          />
        ) : (
          reminder.object?.emoji || '◷'
        )}
      </div>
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

export default Dashboard