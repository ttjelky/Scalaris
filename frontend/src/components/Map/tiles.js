// Map tiles for every Leaflet map in the app.
// OpenStreetMap standard tiles need no API key (CARTO basemaps now do).
// The light grey look comes from a CSS filter on the tile pane (see MapView.module.css).
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const TILE_MAX_ZOOM = 19;
