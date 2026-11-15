import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { MockWebSocket } from '../test-utils/mockWebSocket'
import { NotificationsProvider } from '../context/NotificationsContext'
import useNotifications from './useNotifications.js'

vi.mock('../api/axios', () => ({
  getFreshAccessToken: vi.fn(async () => 'mock-token'),
}))

const auth = { isAuthenticated: true, loading: false }
vi.mock('../context/AuthContext', () => ({
  useAuth: () => auth,
}))

beforeEach(() => {
  MockWebSocket.instances = []
  vi.stubGlobal('WebSocket', MockWebSocket)
  auth.isAuthenticated = true
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const wrapper = ({ children }) => <NotificationsProvider>{children}</NotificationsProvider>

describe('useNotifications (one socket for the whole app)', () => {
  it('opens a single socket even with several consumers', async () => {
    renderHook(() => [useNotifications(), useNotifications()], { wrapper })
    await act(async () => {})
    expect(MockWebSocket.instances).toHaveLength(1)
    expect(MockWebSocket.last().url).toContain('/api/ws/notifications/')
  })

  it('updates the count and bumps version', async () => {
    const { result } = renderHook(() => useNotifications(), { wrapper })
    await act(async () => {})
    act(() => MockWebSocket.last().receive({ type: 'notification_count', count: 3 }))
    expect(result.current.notifCount).toBe(3)
    expect(result.current.version).toBe(1)
  })

  it('refreshCount asks the server for the count', async () => {
    const { result } = renderHook(() => useNotifications(), { wrapper })
    await act(async () => {})
    const ws = MockWebSocket.last()
    ws.open()
    act(() => result.current.refreshCount())
    expect(ws.sent).toContainEqual({ type: 'get_count' })
  })

  it('does not connect for anonymous users', async () => {
    auth.isAuthenticated = false
    renderHook(() => useNotifications(), { wrapper })
    await act(async () => {})
    expect(MockWebSocket.instances).toHaveLength(0)
  })
})
