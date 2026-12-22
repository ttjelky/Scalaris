// Справжні місця (кав'ярні, парки, майданчики) з даних OpenStreetMap, які вже
// є у векторній карті. Окремих запитів немає: шукаємо серед того, що завантажила
// карта, тож пошук працює в тій її частині, яку видно, і нікому не каже, що шукають.
import { useSyncExternalStore } from 'react';
import { getLang } from '../i18n';
import { metersBetween } from './geo';

export const PLACES_LAYER = 'places';
/** Масштаб Leaflet, з якого в тайлах є всі місця */
export const PLACES_ZOOM = 15;

/**
 * Групи місць. classes і subclasses — значення полів шару poi (OpenMapTiles);
 * kinds — що тут зазвичай роблять: перше пропонуємо головною кнопкою.
 */
export const PLACE_GROUPS = [
  {
    id: 'cafe', label: 'Кав’ярні', one: 'Кав’ярня', glyph: 'coffee', kinds: ['coffee', 'games'],
    classes: ['cafe', 'ice_cream', 'bakery'], subclasses: ['coffee', 'tea', 'confectionery', 'pastry'],
  },
  {
    id: 'food', label: 'Їжа й бари', one: 'Їжа', glyph: 'food', kinds: ['food', 'games'],
    classes: ['restaurant', 'fast_food', 'bar', 'beer'], subclasses: ['food_court', 'biergarten'],
  },
  {
    id: 'nature', label: 'Парки', one: 'Парк', glyph: 'walk', kinds: ['walk', 'workout'],
    classes: ['park', 'garden', 'playground', 'campsite', 'zoo', 'dog_park', 'picnic_site'],
    subclasses: ['viewpoint', 'nature_reserve', 'beach'],
  },
  {
    id: 'sport', label: 'Спорт', one: 'Спорт', glyph: 'ball', kinds: ['ball', 'workout'],
    classes: ['pitch', 'stadium', 'sports_centre', 'athletics', 'swimming', 'golf', 'ice_rink'],
    subclasses: ['fitness_centre', 'fitness_station', 'horse_riding', 'climbing'],
  },
  {
    id: 'culture', label: 'Культура', one: 'Цікаве місце', glyph: 'culture', kinds: ['culture', 'walk'],
    classes: ['museum', 'theatre', 'cinema', 'castle', 'monument', 'place_of_worship', 'music'],
    subclasses: ['gallery', 'arts_centre', 'library', 'attraction', 'ruins', 'community_centre'],
  },
  {
    id: 'transit', label: 'Транспорт', one: 'Станція', glyph: 'transit', kinds: ['', 'walk'],
    classes: ['railway', 'ferry_terminal', 'aerialway'], subclasses: ['bus_station'],
  },
  {
    id: 'shop', label: 'Магазини й послуги', one: 'Заклад', glyph: 'shop', kinds: ['', 'walk'],
    classes: ['grocery', 'lodging', 'college', 'hospital', 'pharmacy', 'town_hall', 'post'],
    subclasses: ['mall', 'department_store', 'convenience', 'books'],
  },
];

const GROUP = Object.fromEntries(PLACE_GROUPS.map((g) => [g.id, g]));
/** Точка без місця: тривале натискання на карту */
const POINT = { id: 'point', label: 'Точка на карті', one: 'Точка на карті', glyph: 'point', kinds: ['', 'walk'] };

// Точніші підписи за subclass; решта — назва групи
const TYPE_LABEL = {
  bakery: 'Пекарня', ice_cream: 'Морозиво', confectionery: 'Кондитерська',
  restaurant: 'Ресторан', fast_food: 'Фастфуд', bar: 'Бар', pub: 'Паб',
  playground: 'Дитячий майданчик', garden: 'Сад', viewpoint: 'Оглядова точка', camp_site: 'Кемпінг', zoo: 'Зоопарк',
  soccer: 'Футбольне поле', basketball: 'Баскетбольний майданчик', volleyball: 'Волейбольний майданчик',
  tennis: 'Тенісний корт', stadium: 'Стадіон', sports_centre: 'Спорткомплекс', pitch: 'Спортмайданчик',
  fitness_centre: 'Спортзал', swimming: 'Басейн',
  museum: 'Музей', theatre: 'Театр', cinema: 'Кіно', gallery: 'Галерея', arts_centre: 'Арт-центр',
  library: 'Бібліотека', books: 'Книгарня', monument: 'Пам’ятник', castle: 'Замок', place_of_worship: 'Храм',
  supermarket: 'Супермаркет', mall: 'Торговий центр', marketplace: 'Ринок', hotel: 'Готель', pharmacy: 'Аптека',
};
// без назви показуємо лише те, куди йдуть і без неї: поле, майданчик, краєвид
const UNNAMED_OK = ['pitch', 'playground', 'viewpoint'];

export function groupOf({ class: cls, subclass } = {}) {
  return (PLACE_GROUPS.find((g) => g.subclasses.includes(subclass))
    || PLACE_GROUPS.find((g) => g.classes.includes(cls)))?.id || null;
}

/** Те саме правило, що й groupOf, але мовою стилю карти */
export function groupExpression() {
  const match = (field, key, fallback) => [
    'match', ['get', field], ...PLACE_GROUPS.flatMap((g) => [g[key], g.id]), fallback,
  ];
  return match('subclass', 'subclasses', match('class', 'classes', ''));
}

export function placesFilter(groups) {
  return ['all',
    ['in', groupExpression(), ['literal', groups]],
    ['any', ['has', 'name'],
      ['in', ['get', 'class'], ['literal', UNNAMED_OK]],
      ['in', ['get', 'subclass'], ['literal', UNNAMED_OK]]],
  ];
}

/** Що показати в пошуку спершу: куди йдуть разом, а не аптеки й відділення пошти */
export const MEETING_GROUPS = PLACE_GROUPS.map((g) => g.id).filter((id) => id !== 'shop' && id !== 'transit');

export const placeGroup = (id) => GROUP[id] || POINT;

/** Об'єкт карти → місце, або null, якщо таке не показуємо */
export function toPlace({ properties: p, geometry }) {
  const group = groupOf(p);
  if (!group || geometry?.type !== 'Point') return null;
  const name = p[`name:${getLang()}`] || p.name || '';
  if (!name && !UNNAMED_OK.includes(p.class) && !UNNAMED_OK.includes(p.subclass)) return null;
  const [lng, lat] = geometry.coordinates;
  return {
    id: `${lat.toFixed(5)},${lng.toFixed(5)},${name}`,
    name,
    group,
    type: TYPE_LABEL[p.subclass] || TYPE_LABEL[p.class] || GROUP[group].one,
    point: [lat, lng],
  };
}

/** Точка, де нічого не позначено, — з нею можна все те саме */
export function pointPlace(point) {
  return { id: point.join(), name: '', group: 'point', type: POINT.one, point };
}

// ---------- Зв'язок із картою ----------
// Карта MapLibre під головною картою. null (растрова підкладка, WebGL вимкнено) —
// місць немає, а решта застосунку працює як завжди.
let vector = null;
let version = 0;
const listeners = new Set();

function changed() {
  version += 1;
  listeners.forEach((fn) => fn());
}

export function attachVector(gl) {
  vector = gl;
  // idle — карта довантажила й домалювала видиму частину
  gl.on('idle', changed);
  changed();
}

export function detachVector(gl) {
  if (vector !== gl) return;
  vector = null;
  changed();
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Чи є місця на карті; компонент перемалюється, коли карта довантажить нові */
export function usePlacesReady() {
  useSyncExternalStore(subscribe, () => version);
  return vector !== null;
}

// палець ширший за значок
const TAP_PX = 14;

/** Місце під пальцем або null */
export function placeAt([lat, lng]) {
  const gl = vector;
  if (!gl?.getLayer(PLACES_LAYER)) return null;
  const { x, y } = gl.project([lng, lat]);
  const found = gl.queryRenderedFeatures(
    [[x - TAP_PX, y - TAP_PX], [x + TAP_PX, y + TAP_PX]], { layers: [PLACES_LAYER] },
  ).map(toPlace).filter(Boolean);
  const away = (p) => metersBetween([lat, lng], p.point);
  return found.sort((a, b) => away(a) - away(b))[0] || null;
}

/** Місця на завантаженій частині карти, від найближчого */
export function placesAround(from, { query = '', groups = null, limit = 40 } = {}) {
  const gl = vector;
  if (!gl?.getSource('map')) return [];
  const needle = query.trim().toLocaleLowerCase();
  const seen = new Map();
  gl.querySourceFeatures('map', { sourceLayer: 'poi' }).forEach((feature) => {
    const place = toPlace(feature);
    // одне місце лежить у кількох тайлах, тож звіряємо за id
    if (!place || seen.has(place.id)) return;
    if (groups?.length && !groups.includes(place.group)) return;
    if (needle && !`${place.name} ${place.type}`.toLocaleLowerCase().includes(needle)) return;
    seen.set(place.id, { ...place, meters: from ? metersBetween(from, place.point) : null });
  });
  return [...seen.values()].sort((a, b) => (a.meters ?? 0) - (b.meters ?? 0)).slice(0, limit);
}

const HUNT_GROUPS = ['culture', 'nature', 'cafe', 'food'];
const HUNT_REACH_M = 1500;
// ближче місце зарахувалося б ще до старту
const HUNT_MIN_M = 100;
const HUNT_GAP_M = 120;

/** Випадкові місця для полювання: у межах прогулянки й не впритул одне до одного */
export function randomHunt(from, count = 5, random = Math.random) {
  const pool = placesAround(from, { groups: HUNT_GROUPS, limit: 400 })
    .filter((p) => p.name && (p.meters === null || (p.meters >= HUNT_MIN_M && p.meters <= HUNT_REACH_M)))
    .map((p) => [random(), p])
    .sort((a, b) => a[0] - b[0]);
  const picked = [];
  pool.forEach(([, place]) => {
    if (picked.length < count && picked.every((p) => metersBetween(p.point, place.point) >= HUNT_GAP_M)) picked.push(place);
  });
  return picked;
}
