import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachVector, detachVector, groupOf, placeAt, placesAround, randomHunt, toPlace } from './places'

const HOME = [50.45, 30.52]
const feature = (properties, lat = 50.45, lng = 30.52) => ({
  properties, geometry: { type: 'Point', coordinates: [lng, lat] },
})
const cafe = (name, lat, lng) => feature({ class: 'cafe', subclass: 'cafe', name }, lat, lng)

let gl
function mount(features) {
  gl = {
    on: vi.fn(),
    getLayer: () => ({}),
    getSource: () => ({}),
    project: () => ({ x: 100, y: 100 }),
    queryRenderedFeatures: vi.fn(() => features),
    querySourceFeatures: vi.fn(() => features),
  }
  attachVector(gl)
}
afterEach(() => { if (gl) detachVector(gl) })

describe('places', () => {
  it('sorts map objects into groups and drops street furniture', () => {
    expect(groupOf({ class: 'beer', subclass: 'pub' })).toBe('food')
    expect(groupOf({ class: 'attraction', subclass: 'viewpoint' })).toBe('nature')
    expect(groupOf({ class: 'waste_basket', subclass: 'waste_basket' })).toBeNull()
  })

  it('keeps unnamed pitches but not unnamed cafés', () => {
    expect(toPlace(feature({ class: 'pitch', subclass: 'soccer' }))).toMatchObject({ name: '', type: 'Футбольне поле', group: 'sport' })
    expect(toPlace(feature({ class: 'cafe', subclass: 'cafe' }))).toBeNull()
  })

  it('lists places from the nearest, once each, and searches by name or type', () => {
    mount([cafe('Далека', 50.46, 30.52), cafe('Близька', 50.451, 30.52), cafe('Близька', 50.451, 30.52),
      feature({ class: 'museum', subclass: 'museum', name: 'Історія' }, 50.452, 30.52)])
    expect(placesAround(HOME).map((p) => p.name)).toEqual(['Близька', 'Історія', 'Далека'])
    expect(placesAround(HOME, { query: 'музей' }).map((p) => p.name)).toEqual(['Історія'])
    expect(placesAround(HOME, { groups: ['cafe'], limit: 1 })).toHaveLength(1)
  })

  it('picks the place closest to the finger', () => {
    mount([cafe('Далі', 50.4503, 30.52), cafe('Тут', 50.4501, 30.52)])
    expect(placeAt(HOME).name).toBe('Тут')
  })

  it('has no places without the vector map', () => {
    expect(placeAt(HOME)).toBeNull()
    expect(placesAround(HOME)).toEqual([])
  })

  it('builds a hunt from places that are apart and within a walk', () => {
    mount([cafe('А', 50.451, 30.52), cafe('Впритул', 50.4511, 30.52), cafe('Б', 50.455, 30.52), cafe('За містом', 50.55, 30.52)])
    const names = randomHunt(HOME, 5, () => 0.5).map((p) => p.name)
    expect(names).toEqual(['А', 'Б'])
  })
})
