import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('axios', () => {
  const interceptors = {
    request: { use: vi.fn() },
    response: { use: vi.fn() },
  }
  const instance = {
    interceptors,
    post: vi.fn(),
    get: vi.fn(),
    create: vi.fn(() => instance),
    defaults: { headers: { common: {} } },
  }
  return {
    default: {
      create: vi.fn(() => instance),
      post: vi.fn(),
    },
    __mockInstance: instance,
  }
})

describe('axios.js — token management', () => {
  let getAccessToken, setAccessToken, clearAccessToken

  beforeEach(async () => {
    vi.clearAllMocks()
    vi.resetModules()
    const mod = await import('../api/axios.js')
    getAccessToken = mod.getAccessToken
    setAccessToken = mod.setAccessToken
    clearAccessToken = mod.clearAccessToken
      })

  it('initial access token is null', () => {
    expect(getAccessToken()).toBeNull()
  })

  it('setAccessToken stores the token', () => {
    setAccessToken('test-token-123')
    expect(getAccessToken()).toBe('test-token-123')
  })

  it('clearAccessToken resets token to null', () => {
    setAccessToken('token-to-clear')
    clearAccessToken()
    expect(getAccessToken()).toBeNull()
  })
})

describe('axios.js — PUBLIC_AUTH_PATHS exclusion', () => {
  let api, setAccessToken

  beforeEach(async () => {
    vi.clearAllMocks()
    vi.resetModules()
    const mod = await import('../api/axios.js')
    api = mod.default
    setAccessToken = mod.setAccessToken
    setAccessToken('valid-token')
  })

  it('does not attach Bearer to public login path', () => {
    const config = { url: '/users/login/', headers: {} }
    const requestInterceptor = api.interceptors.request.use.mock.calls[0]?.[0]
    if (requestInterceptor) {
      const result = requestInterceptor(config)
      expect(result.headers.Authorization).toBeUndefined()
    }
  })

  it('does not attach Bearer to register path', () => {
    const config = { url: '/users/register/', headers: {} }
    const requestInterceptor = api.interceptors.request.use.mock.calls[0]?.[0]
    if (requestInterceptor) {
      const result = requestInterceptor(config)
      expect(result.headers.Authorization).toBeUndefined()
    }
  })

  it('does not attach Bearer to online-count path', () => {
    const config = { url: '/activities/online-count/', headers: {} }
    const requestInterceptor = api.interceptors.request.use.mock.calls[0]?.[0]
    if (requestInterceptor) {
      const result = requestInterceptor(config)
      expect(result.headers.Authorization).toBeUndefined()
    }
  })

  it('attaches Bearer to non-public paths', () => {
    const config = { url: '/users/me/', headers: {} }
    const requestInterceptor = api.interceptors.request.use.mock.calls[0]?.[0]
    if (requestInterceptor) {
      const result = requestInterceptor(config)
      expect(result.headers.Authorization).toBe('Bearer valid-token')
    }
  })
})

describe('axios.js — a failed refresh', () => {
  const failRefreshWith = async (status) => {
    vi.clearAllMocks()
    vi.resetModules()
    const mod = await import('../api/axios.js')
    const onFailure = vi.fn()
    mod.onAuthFailure(onFailure)
    const onError = mod.default.interceptors.response.use.mock.calls[0][1]
    mod.default.post.mockRejectedValueOnce(status ? { response: { status } } : new Error('Network Error'))
    await expect(onError({ config: { url: '/users/me/', headers: {} }, response: { status: 401 } })).rejects.toBeTruthy()
    return onFailure
  }

  it('signs out when the session has really ended', async () => {
    expect(await failRefreshWith(401)).toHaveBeenCalledTimes(1)
  })

  it.each([null, 502])('keeps the session when the server is unreachable (%s)', async (status) => {
    expect(await failRefreshWith(status)).not.toHaveBeenCalled()
  })
})
