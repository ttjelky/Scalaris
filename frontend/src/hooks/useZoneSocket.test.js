import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { MockWebSocket } from '../test-utils/mockWebSocket'
import useZoneSocket from './useZoneSocket.js'

vi.mock('../api/axios', () => ({
  getFreshAccessToken: vi.fn(async () => 'mock-token'),
}))

beforeEach(() => {
  MockWebSocket.instances = []
  vi.stubGlobal('WebSocket', MockWebSocket)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useZoneSocket', () => {
  it('collects deleted zone ids and ignores other messages', async () => {
    const { result } = renderHook(() => useZoneSocket())
    await act(async () => {})
    const ws = MockWebSocket.last()
    expect(ws.url).toContain('/api/ws/zones/')

    act(() => ws.receive({ type: 'zone_deleted', activity_id: 1 }))
    act(() => ws.receive({ type: 'zone_deleted', activity_id: 2 }))
    act(() => ws.receive({ type: 'something_else', activity_id: 3 }))
    act(() => ws.receive('garbage'))
    expect([...result.current.deletedZoneIds]).toEqual([1, 2])
  })

  it('closes on unmount', async () => {
    const { unmount } = renderHook(() => useZoneSocket())
    await act(async () => {})
    const ws = MockWebSocket.last()
    unmount()
    expect(ws.readyState).toBe(MockWebSocket.CLOSED)
  })
})
