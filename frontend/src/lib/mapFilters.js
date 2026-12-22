// Що показувати на карті. Зберігається на пристрої.
import { PLACE_GROUPS } from './places';

const KEY = 'scalaris:map-filters';

/** Ключ групи місць серед фільтрів */
export function placeKey(group) {
  return `place_${group}`;
}

export const DEFAULT_FILTERS = {
  people: true,
  friendsOnly: false,
  gathering: true,
  cross: true,
  quest: true,
  zone: true,
  hunt: true,
  ...Object.fromEntries(PLACE_GROUPS.map((g) => [placeKey(g.id), true])),
};

export function loadFilters() {
  try {
    return { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function saveFilters(filters) {
  try {
    localStorage.setItem(KEY, JSON.stringify(filters));
  } catch {
    // не критично
  }
}

/** Групи місць, які зараз видно */
export function shownPlaces(filters) {
  return PLACE_GROUPS.map((g) => g.id).filter((id) => filters[placeKey(id)]);
}

/** Скільки фільтрів відрізняються від стандартних — для бейджа на кнопці */
export function activeFilterCount(filters) {
  return Object.keys(DEFAULT_FILTERS).filter((k) => filters[k] !== DEFAULT_FILTERS[k]).length;
}
