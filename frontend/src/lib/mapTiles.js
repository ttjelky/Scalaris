import L from 'leaflet';

// Тайли карти — одне джерело для головної карти й карт у формах.
//
// Раніше були CARTO basemaps, але тепер вони без API-ключа віддають заглушку
// «API KEY REQUIRED». Тому за замовчуванням — OpenStreetMap, а спокійний
// монохромний вигляд (і темна версія) робиться CSS-фільтром у base.css
// (.leaflet-tile-pane). Свій сервер тайлів можна задати в .env:
//   VITE_MAP_TILES=https://.../{z}/{x}/{y}.png
//   VITE_MAP_TILES_FILTER=off   — якщо тайли вже монохромні й фільтр не потрібен

// без піддоменів {s} — так рекомендує OSM
export const TILE_URL = import.meta.env?.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_MAX_ZOOM = 19;

export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

if (typeof document !== 'undefined' && import.meta.env?.VITE_MAP_TILES_FILTER === 'off') {
  document.documentElement.dataset.tilesFilter = 'off';
}

// Бренд-колір для ліній і кіл, які Leaflet малює сам (стилі CSS туди не доходять)
export const ACCENT = '#c6f135';

// Точка, яку тягне користувач, — чорне коло в лаймовому кільці замість синьої
// шпильки Leaflet. Опційний виклик: у тестах leaflet замоканий без divIcon.
export function pickerIcon() {
  return L.divIcon?.({
    className: 'map-picker',
    html: '<span></span>',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

// Нумерований чекпоінт маршруту кросу
export function checkpointPickerIcon(index, color) {
  return L.divIcon?.({
    className: 'map-picker map-picker--numbered',
    html: `<span style="--pin:${color}">${index + 1}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}
