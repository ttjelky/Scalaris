// Важка частина карти: MapLibre завантажується окремим файлом і лише коли потрібна.
import { setWorkerUrl } from 'maplibre-gl';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { VECTOR_ATTRIBUTION, VECTOR_HOST } from './mapTiles';
import { buildMapStyle } from './mapStyle';
import { providePlaceIcons } from './placeIcons';

// воркер — звичайний файл із нашого домену: так його пропускає CSP
setWorkerUrl(new URL(workerUrl, window.location.href).href);

/** Додає на карту Leaflet шар, який малює MapLibre. */
export function addVectorLayer(map, look) {
  const layer = maplibreGL({
    style: buildMapStyle({ ...look, host: VECTOR_HOST }),
    attributionControl: { customAttribution: VECTOR_ATTRIBUTION },
    fadeDuration: 150,
  }).addTo(map);
  const gl = layer.getMaplibreMap();
  providePlaceIcons(gl);
  return layer;
}

/** Нова тема чи інший набір місць — без перезавантаження тайлів */
export function restyleVector(layer, look) {
  layer.getMaplibreMap()?.setStyle(buildMapStyle({ ...look, host: VECTOR_HOST }));
}
