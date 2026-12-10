
import { useState } from 'react'
import { api } from '../utils/api.js'
import './AuthForm.css'

function AuthForm({ onLogin, notice: initialNotice = '' }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(initialNotice)

  const registering = mode === 'register'

  function switchMode() {
    setMode(registering ? 'login' : 'register')
    setPassword('')
    setConfirmPassword('')
    setError('')
    setNotice('')
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (loading) return

    setError('')
    setNotice('')

    if (registering && password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    if (
      registering &&
      (password.length < 15 || password.length > 128)
    ) {
      setError('Password must contain 15 to 128 characters.')
      return
    }

    setLoading(true)

    try {
      if (registering) {
        await api('/api/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
          }),
        })

        setMode('login')
        setName('')
        setNotice('Account created successfully. Please sign in.')
      } else {
        const result = await api('/api/login', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        })

        onLogin(result.user)
      }
    } catch (err) {
      setError(err.message || 'Unable to connect. Please try again.')
    } finally {
      setPassword('')
      setConfirmPassword('')
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="brand-icon">P</span>
          <strong>PlaceBack</strong>
        </div>

        <div className="auth-heading">
          <h1>
            {registering ? 'Create your account' : 'Welcome back'}
          </h1>
          <p>
            {registering
              ? 'Give everything a place.'
              : 'Sign in to find your things.'}
          </p>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="auth-notice" role="status">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {registering && (
            <label className="field">
              Full name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                maxLength={100}
                disabled={loading}
                required
              />
            </label>
          )}

          <label className="field">
            Email address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
              disabled={loading}
              required
            />
          </label>

          <label className="field">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={
                registering ? 'new-password' : 'current-password'
              }
              minLength={registering ? 15 : undefined}
              maxLength={128}
              disabled={loading}
              required
            />
          </label>

          {registering && (
            <>
              <p className="auth-password-hint">
                Use a password containing 15 to 128 characters.
              </p>

              <label className="field">
                Confirm password
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  autoComplete="new-password"
                  maxLength={128}
                  disabled={loading}
                  required
                />
              </label>
            </>
          )}

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={loading}
          >
            {loading
              ? 'Please wait...'
              : registering
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>

        <div className="auth-switch">
          <span>
            {registering
              ? 'Already have an account?'
              : "Don't have an account?"}
          </span>

          <button
            type="button"
            className="auth-link"
            onClick={switchMode}
            disabled={loading}
          >
            {registering ? 'Sign in' : 'Create an account'}
          </button>
        </div>
      </section>

      <footer className="auth-footer">
        PlaceBack · A little more organized, every day.
      </footer>
    </main>
  )
}

export default AuthForm
