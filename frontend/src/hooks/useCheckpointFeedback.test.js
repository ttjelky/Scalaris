import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import useCheckpointFeedback from './useCheckpointFeedback'

describe('useCheckpointFeedback', () => {
  beforeEach(() => { navigator.vibrate = vi.fn() })
  afterEach(() => { delete navigator.vibrate })

  it('stays quiet on opening and vibrates for every new checkpoint', () => {
    const onPass = vi.fn()
    const { rerender } = renderHook((props) => useCheckpointFeedback({ total: 3, onPass, ...props }), {
      initialProps: { activityId: 1, passed: 1 },
    })
    expect(navigator.vibrate).not.toHaveBeenCalled()
    rerender({ activityId: 1, passed: 2 })
    expect(onPass).toHaveBeenLastCalledWith({ passed: 2, finished: false })
    rerender({ activityId: 1, passed: 3 })
    expect(onPass).toHaveBeenLastCalledWith({ passed: 3, finished: true })
    expect(navigator.vibrate).toHaveBeenCalledTimes(2)
    rerender({ activityId: 2, passed: 5 })
    expect(onPass).toHaveBeenCalledTimes(2)
  })
})
