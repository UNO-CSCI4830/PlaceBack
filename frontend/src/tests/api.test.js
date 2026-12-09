
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../utils/api.js'

describe('PlaceBack API helper', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function mockResponse(body, status = 200) {
    fetchMock.mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: vi.fn().mockResolvedValue(body),
    })
  }

  it('returns JSON from successful requests', async () => {
    const objects = [{ id: 1, name: 'Spare Keys' }]
    mockResponse(objects)

    const result = await api('/api/objects')

    expect(result).toEqual(objects)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('uses the requested API endpoint', async () => {
    mockResponse([])

    await api('/api/objects')

    const [url] = fetchMock.mock.calls[0]

    expect(url).toMatch(/\/api\/objects$/)
  })

  it('includes session cookie credentials', async () => {
    mockResponse({})

    await api('/api/me')

    const [, options] = fetchMock.mock.calls[0]

    expect(options.credentials).toBe('include')
  })

  it('includes the required CSRF protection header', async () => {
    mockResponse({})

    await api('/api/me')

    const [, options] = fetchMock.mock.calls[0]

    expect(options.headers.get('X-PlaceBack-Request')).toBe('1')
  })

  it('includes JSON content type for request bodies', async () => {
    mockResponse({}, 201)

    await api('/api/objects', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Spare Keys',
        location: 'Desk drawer',
      }),
    })

    const [, options] = fetchMock.mock.calls[0]

    expect(options.headers.get('Content-Type')).toBe('application/json')
  })

  it('preserves request methods and bodies', async () => {
    mockResponse({})

    const body = JSON.stringify({ location: 'Bedroom' })

    await api('/api/objects/1', {
      method: 'PATCH',
      body,
    })

    const [, options] = fetchMock.mock.calls[0]

    expect(options.method).toBe('PATCH')
    expect(options.body).toBe(body)
  })

  it('preserves custom request headers', async () => {
    mockResponse({})

    await api('/api/objects', {
      headers: {
        'X-Custom-Header': 'test-value',
      },
    })

    const [, options] = fetchMock.mock.calls[0]

    expect(options.headers.get('X-Custom-Header')).toBe('test-value')
    expect(options.headers.get('X-PlaceBack-Request')).toBe('1')
  })

  it('preserves an explicitly supplied content type', async () => {
    mockResponse({})

    await api('/api/objects', {
      method: 'POST',
      body: 'test body',
      headers: {
        'Content-Type': 'text/plain',
      },
    })

    const [, options] = fetchMock.mock.calls[0]

    expect(options.headers.get('Content-Type')).toBe('text/plain')
  })

  it('does not allow credentials to be disabled', async () => {
    mockResponse({})

    await api('/api/me', {
      credentials: 'omit',
    })

    const [, options] = fetchMock.mock.calls[0]

    expect(options.credentials).toBe('include')
  })

  it('does not allow the CSRF header to be overridden', async () => {
    mockResponse({})

    await api('/api/logout', {
      method: 'POST',
      headers: {
        'X-PlaceBack-Request': 'invalid',
      },
    })

    const [, options] = fetchMock.mock.calls[0]

    expect(options.headers.get('X-PlaceBack-Request')).toBe('1')
  })

  it('returns null for successful responses without content', async () => {
    const json = vi.fn()

    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
      json,
    })

    const result = await api('/api/logout', {
      method: 'POST',
    })

    expect(result).toBeNull()
    expect(json).not.toHaveBeenCalled()
  })

  it('throws an ApiError for unsuccessful requests', async () => {
    mockResponse({
      error: 'Authentication required.',
    }, 401)

    await expect(api('/api/me')).rejects.toBeInstanceOf(ApiError)
  })

  it('preserves HTTP status codes and backend error messages', async () => {
    mockResponse({
      error: 'Invalid email or password.',
    }, 401)

    await expect(api('/api/login', {
      method: 'POST',
    })).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      message: 'Invalid email or password.',
    })
  })

  it('provides a fallback message for empty error responses', async () => {
    mockResponse({}, 500)

    await expect(api('/api/objects')).rejects.toMatchObject({
      status: 500,
      message: 'Something went wrong.',
    })
  })

  it('handles error responses containing invalid JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: vi.fn().mockRejectedValue(new SyntaxError('Invalid JSON')),
    })

    await expect(api('/api/objects')).rejects.toMatchObject({
      status: 502,
      message: 'Something went wrong.',
    })
  })

  it('propagates network connection failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(api('/api/objects')).rejects.toThrow('Failed to fetch')
  })
})
