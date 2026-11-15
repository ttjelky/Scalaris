import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { MockWebSocket } from '../test-utils/mockWebSocket'
import useActivitySocket from './useActivitySocket.js'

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

async function connected(id = 42) {
  const hook = renderHook(() => useActivitySocket(id))
  await act(async () => {})
  return { ...hook, ws: MockWebSocket.last() }
}

describe('useActivitySocket hook', () => {
  it('does not connect when activityId is null', async () => {
    renderHook(() => useActivitySocket(null))
    await act(async () => {})
    expect(MockWebSocket.instances).toHaveLength(0)
  })

  it('opens the activity-specific socket without a token in the URL', async () => {
    const { ws } = await connected()
    expect(ws.url).toContain('/api/ws/activity/42/')
    expect(ws.url).not.toContain('token')
  })

  it('sets participants and liveStatus from activity_state', async () => {
    const { result, ws } = await connected()
    act(() => ws.receive({ type: 'activity_state', participants: [{ id: 1, username: 'bob' }], live_status: 'active' }))
    expect(result.current.participants).toEqual([{ id: 1, username: 'bob' }])
    expect(result.current.liveStatus).toBe('active')
  })

  it('merges participant_update without losing fields like avatar', async () => {
    const { result, ws } = await connected()
    act(() => ws.receive({
      type: 'activity_state',
      participants: [{ id: 1, username: 'bob', status: 'pending', avatar: '/a.jpg' }],
      live_status: 'active',
    }))
    act(() => ws.receive({ type: 'participant_update', participant: { id: 1, status: 'accepted' }, activity_status: 'active' }))
    expect(result.current.participants).toHaveLength(1)
    expect(result.current.participants[0]).toMatchObject({ status: 'accepted', avatar: '/a.jpg' })
  })

  it('appends a new participant', async () => {
    const { result, ws } = await connected()
    act(() => ws.receive({ type: 'participant_update', participant: { id: 2, username: 'carol' } }))
    expect(result.current.participants[0].username).toBe('carol')
  })

  it('distinguishes completed from cancelled', async () => {
    const { result, ws } = await connected()
    act(() => ws.receive({ type: 'activity_cancelled', reason: 'completed' }))
    expect(result.current.cancelled).toBe(true)
    expect(result.current.endReason).toBe('completed')
    expect(result.current.liveStatus).toBe('completed')
  })

  it('collects chat messages', async () => {
    const { result, ws } = await connected()
    act(() => ws.receive({ type: 'chat_message', message: { id: 1, text: 'привіт' } }))
    expect(result.current.incomingMessages).toEqual([{ id: 1, text: 'привіт' }])
  })

  it('closes the socket on unmount', async () => {
    const { unmount, ws } = await connected()
    unmount()
    expect(ws.readyState).toBe(MockWebSocket.CLOSED)
  })
})
