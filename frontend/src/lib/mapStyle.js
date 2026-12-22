// Стиль векторної карти в кольорах Scalaris. Карту малює WebGL, а він не бачить
// CSS-змінних, тому кольори карти — виняток із правила «лише tokens.css»: вони тут.
// Тони ті самі, що в токенах: вода — sky, парки — lime, головні дороги — peach.

import { PLACES_LAYER, groupExpression, placesFilter } from './places';

const LIGHT = {
  land: '#f4f4f1',
  built: '#eeeeea',
  park: '#dcf0ae',
  sport: '#cdea8e',
  water: '#b9e8f8',
  building: '#e3e3de',
  buildingLine: '#d8d8d2',
  road: '#ffffff',
  roadCasing: '#dddcd6',
  major: '#fee7c4',
  majorCasing: '#f0d3a6',
  path: '#c9cabf',
  rail: '#d0d0cc',
  label: '#4b4b4b',
  labelSoft: '#80807b',
  waterLabel: '#3f7f95',
  halo: '#ffffff',
};

const DARK = {
  land: '#17181b',
  built: '#1b1c20',
  park: '#232e17',
  sport: '#2b3a1a',
  water: '#12303c',
  building: '#24262b',
  buildingLine: '#2d2f35',
  road: '#33353c',
  roadCasing: '#1d1e22',
  major: '#4b4336',
  majorCasing: '#2a261f',
  path: '#3a3d36',
  rail: '#303238',
  label: '#c4c4c8',
  labelSoft: '#8c8c93',
  waterLabel: '#6fb3ca',
  halo: '#17181b',
};

// Місця тихіші за маркери активностей: дрібні кружечки в приглушених тонах
export const PLACE_COLORS = {
  light: {
    cafe: '#f2c08a', food: '#f3aa9b', nature: '#b5d97a', sport: '#a5d8c0', culture: '#c3bff0',
    transit: '#a4d9ee', shop: '#d3d4d8', ring: '#ffffff', glyph: '#2b2b2b', label: '#4b4b4b',
  },
  dark: {
    cafe: '#8a6338', food: '#8b5348', nature: '#55722c', sport: '#3f7560', culture: '#605b98',
    transit: '#34718a', shop: '#4b4d55', ring: '#17181b', glyph: '#f4f4f1', label: '#b4b4ba',
  },
};

const MINOR = ['minor', 'service', 'track'];
const MAJOR = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
const isClass = (...names) => ['in', ['get', 'class'], ['literal', names.flat()]];
const byZoom = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];

/**
 * @param {{ theme: 'light' | 'dark', host: string, lang: string, places?: string[] }} params
 *   host — сервер у форматі OpenFreeMap: /planet (TileJSON) і /fonts
 *   places — які групи місць показувати (lib/places.js); порожньо — жодних
 */
export function buildMapStyle({ theme, host, lang, places = [] }) {
  const c = theme === 'dark' ? DARK : LIGHT;
  const name = ['coalesce', ['get', `name:${lang}`], ['get', 'name']];
  const layer = (id, type, sourceLayer, rest) => ({
    id, type, source: 'map', 'source-layer': sourceLayer, ...rest,
  });
  const line = (id, filter, color, width, rest = {}) => layer(id, 'line', 'transportation', {
    filter,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width, ...rest.paint },
    ...(rest.minzoom ? { minzoom: rest.minzoom } : {}),
  });
  const label = (id, sourceLayer, { size, color = c.label, font = 'Noto Sans Regular', layout = {}, ...rest }) => (
    layer(id, 'symbol', sourceLayer, {
      ...rest,
      layout: { 'text-field': name, 'text-font': [font], 'text-size': size, 'text-max-width': 8, ...layout },
      paint: { 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
    })
  );

  return {
    version: 8,
    sources: { map: { type: 'vector', url: `${host}/planet` } },
    glyphs: `${host}/fonts/{fontstack}/{range}.pbf`,
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      layer('built', 'fill', 'landuse', { filter: isClass('residential', 'commercial', 'industrial'), paint: { 'fill-color': c.built } }),
      layer('green', 'fill', 'landcover', { filter: isClass('grass', 'wood'), paint: { 'fill-color': c.park, 'fill-opacity': 0.75 } }),
      layer('park', 'fill', 'park', { paint: { 'fill-color': c.park } }),
      layer('sport', 'fill', 'landuse', { filter: isClass('pitch', 'stadium', 'playground', 'track'), paint: { 'fill-color': c.sport } }),
      layer('water', 'fill', 'water', { filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } }),
      layer('stream', 'line', 'waterway', { paint: { 'line-color': c.water, 'line-width': byZoom(11, 1, 18, 8) } }),
      layer('building', 'fill', 'building', {
        minzoom: 13,
        paint: {
          'fill-color': c.building,
          'fill-outline-color': c.buildingLine,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 1],
        },
      }),
      line('path', isClass('path', 'pedestrian'), c.path, byZoom(14, 1, 18, 4), {
        minzoom: 14, paint: { 'line-dasharray': [1.5, 1.5] },
      }),
      line('rail', isClass('rail', 'transit'), c.rail, byZoom(12, 1, 18, 3)),
      line('minor-casing', isClass(MINOR), c.roadCasing, byZoom(13, 1.4, 18, 15), { minzoom: 13 }),
      line('major-casing', isClass(MAJOR), c.majorCasing, byZoom(8, 1.4, 14, 6.5, 18, 27)),
      line('minor', isClass(MINOR), c.road, byZoom(13, 0.8, 18, 12), { minzoom: 13 }),
      line('major', isClass(MAJOR), c.major, byZoom(8, 0.8, 14, 5, 18, 23)),
      label('water-label', 'water_name', { size: 12, color: c.waterLabel, font: 'Noto Sans Italic' }),
      label('road-label', 'transportation_name', {
        minzoom: 14,
        size: ['interpolate', ['linear'], ['zoom'], 14, 10.5, 18, 14],
        color: c.labelSoft,
        layout: { 'symbol-placement': 'line' },
      }),
      ...(places.length ? [layer(PLACES_LAYER, 'symbol', 'poi', {
        minzoom: 14,
        filter: placesFilter(places),
        layout: {
          'icon-image': ['concat', 'place-', groupExpression(), `-${theme}`],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.8, 17, 1.1],
          'icon-padding': ['interpolate', ['linear'], ['zoom'], 14, 9, 16, 3],
          // тісно — лишаємо значок без підпису
          'text-optional': true,
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10.5, 17, 12.5],
          'text-max-width': 8,
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
          'text-radial-offset': 1.15,
          'text-justify': 'auto',
          // магазини й транспорт поступаються тим, куди ходять разом
          'symbol-sort-key': ['+', ['get', 'rank'], ['match', groupExpression(), ['shop', 'transit'], 60, 0]],
        },
        paint: {
          'text-color': PLACE_COLORS[theme].label, 'text-halo-color': c.halo, 'text-halo-width': 1.4,
        },
      })] : []),
      label('district-label', 'place', {
        maxzoom: 16,
        filter: isClass('suburb', 'quarter', 'neighbourhood', 'village'),
        size: ['interpolate', ['linear'], ['zoom'], 11, 11, 15, 14],
        color: c.labelSoft,
        font: 'Noto Sans Bold',
      }),
      label('city-label', 'place', {
        maxzoom: 14,
        filter: isClass('city', 'town'),
        size: ['interpolate', ['linear'], ['zoom'], 6, 13, 13, 20],
        font: 'Noto Sans Bold',
      }),
    ],
  };
}
