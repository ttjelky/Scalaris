import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn().mockResolvedValue({}) },
}))
import useGeoTracking from './useGeoTracking'

const fail = (code) => ({ code, PERMISSION_DENIED: 1 })
let onFix, onFail

beforeEach(() => {
  vi.stubGlobal('navigator', {
    language: 'uk',
    geolocation: { watchPosition: (ok, err) => { onFix = ok; onFail = err; return 1 }, clearWatch: vi.fn() },
  })
})
afterEach(() => vi.unstubAllGlobals())

const fix = () => act(async () => onFix({ coords: { latitude: 50, longitude: 30 } }))

describe('useGeoTracking', () => {
  it('keeps the map when the signal is lost after a fix', async () => {
    const { result } = renderHook(() => useGeoTracking(true))
    await fix()
    await act(async () => onFail(fail(3)))
    expect(result.current.error).toBe('')
    expect(result.current.position).toEqual([50, 30])
  })

  it('explains a revoked permission even after a fix', async () => {
    const { result } = renderHook(() => useGeoTracking(true))
    await fix()
    await act(async () => onFail(fail(1)))
    expect(result.current.error).toMatch(/заборонено/)
  })

  it('reports an error when there was no fix at all', async () => {
    const { result } = renderHook(() => useGeoTracking(true))
    await act(async () => onFail(fail(2)))
    expect(result.current.error).not.toBe('')
    expect(result.current.loading).toBe(false)
  })
})
