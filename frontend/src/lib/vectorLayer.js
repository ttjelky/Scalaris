// Важка частина карти: MapLibre завантажується окремим файлом і лише коли потрібна.
import { setWorkerUrl } from 'maplibre-gl';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { VECTOR_ATTRIBUTION, VECTOR_HOST } from './mapTiles';
import { buildMapStyle } from './mapStyle';

// воркер — звичайний файл із нашого домену: так його пропускає CSP
setWorkerUrl(new URL(workerUrl, window.location.href).href);

/** Шар Leaflet, під яким малює MapLibre. */
export function createVectorLayer({ theme, lang }) {
  return maplibreGL({
    style: buildMapStyle({ theme, lang, host: VECTOR_HOST }),
    attributionControl: { customAttribution: VECTOR_ATTRIBUTION },
    fadeDuration: 150,
  });
}

export function setVectorTheme(layer, { theme, lang }) {
  layer.getMaplibreMap()?.setStyle(buildMapStyle({ theme, lang, host: VECTOR_HOST }));
}
