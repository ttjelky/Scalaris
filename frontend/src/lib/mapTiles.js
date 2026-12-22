// Підкладка карти — одне місце для всіх карт застосунку.
//
// За замовчуванням — векторна карта в кольорах бренду (lib/mapStyle.js) з
// OpenFreeMap: безкоштовно й без ключа. Якщо WebGL немає або сервер не
// відповідає, показуємо звичайні тайли OpenStreetMap. Змінні у .env:
//   VITE_VECTOR_TILES=https://...   — свій сервер у форматі OpenFreeMap; off — без векторної
//   VITE_MAP_TILES=https://.../{z}/{x}/{y}.png — свої растрові тайли (вимикають векторну)
//   VITE_MAP_TILES_FILTER=off       — якщо растрові тайли вже монохромні

const env = import.meta.env || {};

// без піддоменів {s} — так рекомендує OSM
export const TILE_URL = env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_MAX_ZOOM = 19;
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const VECTOR_HOST = env.VITE_MAP_TILES || env.VITE_VECTOR_TILES === 'off'
  ? null
  : (env.VITE_VECTOR_TILES || 'https://tiles.openfreemap.org').replace(/\/$/, '');
export const VECTOR_ATTRIBUTION =
  `<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> ${TILE_ATTRIBUTION}`;

if (typeof document !== 'undefined' && env.VITE_MAP_TILES_FILTER === 'off') {
  document.documentElement.dataset.tilesFilter = 'off';
}
