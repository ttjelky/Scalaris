import { describe, it, expect } from 'vitest'
import { nearestGoal } from './badges'
import { headline } from './results'
import { fitRoute } from './storyImage'

describe('nearestGoal', () => {
  it('picks the badge with the largest share done, or the first one for a newcomer', () => {
    const a = { id: 'a', progress: 0, target: 1, earned: false }
    const b = { id: 'b', progress: 7, target: 10, earned: false }
    const done = { id: 'c', progress: 1, target: 1, earned: true }
    expect(nearestGoal([done, a, b]).id).toBe('b')
    expect(nearestGoal([a, { ...b, progress: 0 }]).id).toBe('a')
    expect(nearestGoal([done])).toBeNull()
  })
})

describe('headline', () => {
  it('describes a quest, a finished and an unfinished cross', () => {
    const quest = headline({ category: 'quest' }, { distance_km: 2.345 })
    expect(quest.format(quest.value)).toBe('2.35 км')
    const cross = { category: 'cross', checkpoints: [1, 2, 3] }
    const finished = headline(cross, { finish_seconds: 65, checkpoints_passed: 3 })
    expect(finished.format(finished.value)).toBe('01:05')
    const partial = headline(cross, { finish_seconds: null, checkpoints_passed: 2 })
    expect(partial.format(partial.value)).toBe('2/3')
  })

  it('has nothing to celebrate when a person did not arrive', () => {
    expect(headline({ category: 'gathering' }, { arrived_seconds: null })).toBeNull()
  })
})

describe('fitRoute', () => {
  const box = { x: 0, y: 0, width: 100, height: 50 }
  it('keeps the route inside the box with north up', () => {
    const pts = fitRoute([[50, 30], [50.01, 30.01]], box)
    pts.flat().forEach((v) => expect(v).toBeGreaterThanOrEqual(-0.001))
    expect(pts[1][1]).toBeLessThan(pts[0][1])
    expect(pts[1][0]).toBeGreaterThan(pts[0][0])
  })
  it('survives a route that never moved', () => {
    expect(fitRoute([[50, 30], [50, 30]], box)).toEqual([[50, 25], [50, 25]])
  })
})
