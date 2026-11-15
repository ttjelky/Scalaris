import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MockWebSocket } from '../test-utils/mockWebSocket'
import { openSocket } from './socket'

vi.mock('../api/axios', () => ({
  getFreshAccessToken: vi.fn(async () => 'fresh-token'),
}))

beforeEach(() => {
  MockWebSocket.instances = []
  vi.stubGlobal('WebSocket', MockWebSocket)
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const flush = () => vi.advanceTimersByTimeAsync(0)

describe('openSocket', () => {
  it('authenticates with the first message and keeps the token out of the URL', async () => {
    openSocket('notifications/')
    await flush()
    const ws = MockWebSocket.last()
    expect(ws.url).toMatch(/\/api\/ws\/notifications\/$/)
    expect(ws.url).not.toContain('token')
    ws.open()
    expect(ws.sent[0]).toEqual({ type: 'auth', token: 'fresh-token' })
  })

  it('passes parsed messages to onMessage and ignores garbage', async () => {
    const onMessage = vi.fn()
    openSocket('zones/', { onMessage })
    await flush()
    const ws = MockWebSocket.last()
    ws.receive('not-json')
    ws.receive({ type: 'zone_deleted', activity_id: 5 })
    expect(onMessage).toHaveBeenCalledTimes(1)
    expect(onMessage).toHaveBeenCalledWith({ type: 'zone_deleted', activity_id: 5 })
  })

  it('reconnects after an unexpected close', async () => {
    openSocket('zones/')
    await flush()
    MockWebSocket.last().close(1006)
    await vi.advanceTimersByTimeAsync(1100)
    expect(MockWebSocket.instances).toHaveLength(2)
  })

  it('does not reconnect when access is forbidden (4003)', async () => {
    openSocket('activity/1/')
    await flush()
    MockWebSocket.last().close(4003)
    await vi.advanceTimersByTimeAsync(60000)
    expect(MockWebSocket.instances).toHaveLength(1)
  })

  it('stops for good after close()', async () => {
    const socket = openSocket('zones/')
    await flush()
    socket.close()
    await vi.advanceTimersByTimeAsync(60000)
    expect(MockWebSocket.instances).toHaveLength(1)
  })
})
