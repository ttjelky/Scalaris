import { describe, expect, it } from 'vitest'
import { nextCheckpoint, remainingCheckpoints } from './participants'

const checkpoints = [{ id: 1, latitude: 50.5, longitude: 30.5 }, { id: 2, latitude: 50.46, longitude: 30.5 }, { id: 3, latitude: 50.451, longitude: 30.5 }]
const me = [50.45, 30.5]

describe('remaining checkpoints', () => {
  it('a cross goes in order, a hunt goes to the nearest', () => {
    expect(nextCheckpoint({ category: 'cross', checkpoints }, [], me).id).toBe(1)
    expect(nextCheckpoint({ category: 'hunt', checkpoints }, [], me).id).toBe(3)
    expect(remainingCheckpoints({ category: 'hunt', checkpoints }, [3], me).map((c) => c.id)).toEqual([2, 1])
  })

  it('is empty when everything is passed or there are no checkpoints', () => {
    expect(nextCheckpoint({ category: 'hunt', checkpoints }, [1, 2, 3], me)).toBeNull()
    expect(nextCheckpoint({ category: 'quest' }, [], me)).toBeNull()
  })
})
