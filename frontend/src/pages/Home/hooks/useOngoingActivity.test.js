import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../../hooks/useActivitySocket', () => ({ default: vi.fn() }))
import api from '../../../api/axios'
import useActivitySocket from '../../../hooks/useActivitySocket'
import useOngoingActivity from './useOngoingActivity'

const me = { id: 1, username: 'me' }
const activity = {
  id: 7, title: 'Збір', category: 'gathering', live_status: 'active', creator: me, participants: [],
  latitude: 50, longitude: 30, started_at: new Date().toISOString(),
}
const socket = (over = {}) => ({
  participants: [], cancelled: false, endReason: null, liveStatus: null, incomingMessages: [], syncVersion: 0, ...over,
})
const params = {
  user: me, position: [50, 30], setSheetState: vi.fn(), setHideNonParticipants: vi.fn(), onNotice: vi.fn(), onEnded: vi.fn(),
}
let current

beforeEach(() => {
  vi.clearAllMocks()
  current = activity
  api.get.mockImplementation((url) => Promise.resolve({ data: url.includes('my-active') ? current : { ...activity, fresh: true } }))
  useActivitySocket.mockReturnValue(socket())
})
afterEach(() => vi.useRealTimers())

const setup = async () => {
  const hook = renderHook(() => useOngoingActivity(params))
  await waitFor(() => expect(hook.result.current.ongoingActivity?.id).toBe(7))
  return hook
}

describe('useOngoingActivity', () => {
  it('does not list a join request as a participant and loads the request', async () => {
    const { result, rerender } = await setup()
    const live = socket({ participants: [{ id: 2, status: 'accepted' }, { id: 3, status: 'requested' }] })
    useActivitySocket.mockReturnValue(live)
    api.get.mockReturnValue(new Promise(() => {}))
    rerender()
    expect(result.current.ongoingActivity.participants.map((p) => p.id)).toEqual([2])
    expect(api.get).toHaveBeenLastCalledWith('/activities/7/')
  })

  it('refreshes a scheduled activity when it starts', async () => {
    current = { ...activity, live_status: 'pending' }
    const { result, rerender } = await setup()
    useActivitySocket.mockReturnValue(socket({ liveStatus: 'active' }))
    rerender()
    await waitFor(() => expect(result.current.ongoingActivity.fresh).toBe(true))
  })

  it('closes when you left on another device', async () => {
    const { result, rerender } = await setup()
    useActivitySocket.mockReturnValue(socket({ participants: [{ id: 1, status: 'left' }] }))
    rerender()
    await waitFor(() => expect(result.current.ongoingActivity).toBeNull())
  })

  it('keeps asking the server after time is up until it finishes the activity', async () => {
    vi.useFakeTimers()
    current = { ...activity, category: 'quest', duration_seconds: 1, started_at: new Date(Date.now() - 5000).toISOString() }
    renderHook(() => useOngoingActivity(params))
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(params.onEnded).not.toHaveBeenCalled()

    current = null
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(params.onEnded).toHaveBeenCalledTimes(1)
  })
})
