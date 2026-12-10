
const API_URL = (
  import.meta.env.VITE_API_URL || ''
).replace(/\/+$/, '')

// Preserve HTTP status codes for application error handling.
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// Send authenticated requests to the PlaceBack backend.
export async function api(path, options = {}) {
  const headers = new Headers(options.headers)

  headers.set('X-PlaceBack-Request', '1')

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))

    throw new ApiError(
      body.error || 'Something went wrong.',
      response.status
    )
  }

  if (response.status === 204) {
    return null
  }

  return response.json()
}
