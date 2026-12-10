import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { readSavedObjects, writeSavedObjects } from './utils/storage.js'
import { getPageTitle, showHome } from './utils/navigation.js'
import {
  saveReminder as saveReminderUtil,
  deleteReminder as deleteReminderUtil,
  completeReminder as completeReminderUtil,
  markReminderRead as markReminderReadUtil,
} from './reminderUtils.js'
import {
  normalizeSearchQuery,
  matchesSearch,
  matchesCategory,
  validateObject,
} from './utils/validationSearch.js'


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
import { useCallback, useEffect, useState } from 'react'
import AuthForm from './components/AuthForm.jsx'
import Dashboard from './Dashboard.jsx'
import { api } from './utils/api.js'
import './components/AuthForm.css'

function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const [sessionNotice, setSessionNotice] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [loggingOut, setLoggingOut] = useState(false)

  // Verify the existing session when PlaceBack opens.
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function verifySession() {
      try {
        const result = await api('/api/me', {
          signal: controller.signal,
        })

        if (active) {
          setUser(result.user)
          setSessionError('')
        }
      } catch (err) {
        if (!active) return

        setUser(null)

        if (err.status === 401) {
          setSessionError('')
        } else {
          setSessionError(
            'Unable to verify your session. Please try again.'
          )
        }
      } finally {
        if (active) {
          setCheckingSession(false)
        }
      }
    }

    verifySession()

    return () => {
      active = false
      controller.abort()
    }
  }, [retryCount])

  function retrySession() {
    setCheckingSession(true)
    setSessionError('')
    setRetryCount((current) => current + 1)
  }

  function handleLogin(authenticatedUser) {
    setUser(authenticatedUser)
    setSessionError('')
    setSessionNotice('')
  }

const handleSessionExpired = useCallback(() => {
  setUser(null)
  setSessionError('')
  setSessionNotice('Your session has expired. Please sign in again.')
}, [])

  async function handleLogout() {
    if (loggingOut) return

    setLoggingOut(true)
    setSessionError('')

    try {
      await api('/api/logout', {
        method: 'POST',
      })

      setUser(null)
      setSessionNotice('You have been signed out.')
    } catch (err) {
      if (err.status === 401) {
        setUser(null)
        setSessionNotice('Your session has ended.')
      } else {
        setSessionError(
          'Unable to sign out. Please try again.'
        )
      }
    } finally {
      setLoggingOut(false)
    }
  }

  if (checkingSession) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div className="auth-brand">
            <span className="brand-icon">P</span>
            <strong>PlaceBack</strong>
          </div>

          <div className="auth-heading" role="status">
            <h1>Loading PlaceBack</h1>
            <p>Checking your session...</p>
          </div>
        </section>
      </main>
    )
  }

  if (!user && sessionError) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div className="auth-heading">
            <h1>Connection unavailable</h1>
          </div>

          <div className="auth-error" role="alert">
            {sessionError}
          </div>

          <button
            className="button button-primary auth-submit"
            onClick={retrySession}
          >
            Try again
          </button>
        </section>
      </main>
    )
  }

  if (!user) {
    return <AuthForm onLogin={handleLogin} notice={sessionNotice} />
  }
    return (
        <Dashboard
            key={user.id}
            user={user}
            onLogout={handleLogout}
            onSessionExpired={handleSessionExpired}
            loggingOut={loggingOut}
            sessionError={sessionError}
        />
    )
}

export default App
