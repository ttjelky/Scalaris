// Що показувати на карті. Зберігається на пристрої.
const KEY = 'scalaris:map-filters';

export const DEFAULT_FILTERS = {
  people: true,
  friendsOnly: false,
  gathering: true,
  cross: true,
  quest: true,
  zone: true,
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

/** Скільки фільтрів відрізняються від стандартних — для бейджа на кнопці */
export function activeFilterCount(filters) {
  return Object.keys(DEFAULT_FILTERS).filter((k) => filters[k] !== DEFAULT_FILTERS[k]).length;
}
