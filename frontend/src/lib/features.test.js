import { describe, it, expect } from 'vitest'
import { DEFAULT_OPTIONS, optionsToBody, startDate, validateOptions } from './activityOptions'
import { bearing, metersBetween } from './geo'
import { walkingMinutes } from './time'
import { activeFilterCount, DEFAULT_FILTERS } from './mapFilters'

const t = (s) => s

describe('activity options', () => {
  it('starts now by default and sends no schedule', () => {
    expect(startDate(DEFAULT_OPTIONS)).toBeNull()
    expect(optionsToBody(DEFAULT_OPTIONS, 'Збір')).toMatchObject({ title: 'Збір', scheduled_at: null, is_open: false })
  })

  it('schedules +30 minutes', () => {
    const start = startDate({ ...DEFAULT_OPTIONS, when: '30' })
    expect(start.getTime() - Date.now()).toBeGreaterThan(29 * 60000)
  })

  it('approval only applies to open activities', () => {
    expect(optionsToBody({ ...DEFAULT_OPTIONS, requiresApproval: true }, 'x').requires_approval).toBe(false)
    expect(optionsToBody({ ...DEFAULT_OPTIONS, isOpen: true, requiresApproval: true }, 'x').requires_approval).toBe(true)
  })

  it('rejects a custom time in the past', () => {
    const errs = validateOptions({ ...DEFAULT_OPTIONS, when: 'custom', custom: '2000-01-01T10:00' }, t)
    expect(errs.when).toBeTruthy()
  })
})

describe('geo helpers', () => {
  it('measures ~111 m per 0.001° latitude and points north', () => {
    expect(metersBetween([50, 30], [50.001, 30])).toBeCloseTo(111, 0)
    expect(Math.round(bearing([50, 30], [50.01, 30]))).toBe(0)
    expect(Math.round(bearing([50, 30], [50, 30.01]))).toBe(90)
  })

  it('estimates walking minutes', () => {
    expect(walkingMinutes(800)).toBe(10)
    expect(walkingMinutes(null)).toBeNull()
  })
})

describe('map filters', () => {
  it('counts changed filters', () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0)
    expect(activeFilterCount({ ...DEFAULT_FILTERS, zone: false, friendsOnly: true })).toBe(2)
  })
})
