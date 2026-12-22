import { useEffect, useRef, useState } from 'react';
import { TileLayer, useMap } from 'react-leaflet';
import { getLang } from '../../i18n';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL, VECTOR_HOST } from '../../lib/mapTiles';
import { attachVector, detachVector } from '../../lib/places';
import { usePreferences } from '../../lib/preferences';

// стільки чекаємо на перший кадр векторної карти, перш ніж показати звичайну
const VECTOR_TIMEOUT_MS = 9000;

let webgl = null;
function hasWebGL() {
  if (webgl === null) {
    try {
      webgl = typeof WebGL2RenderingContext !== 'undefined'
        && Boolean(document.createElement('canvas').getContext('webgl2'));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

const toLook = ({ theme, placesKey }) => ({
  theme, lang: getLang(), places: placesKey ? placesKey.split(',') : [],
});

/** Векторна підкладка в кольорах бренду; не вийшло — onFail */
function VectorBase({ theme, places, onFail }) {
  const map = useMap();
  const layerRef = useRef(null);
  // рядок замість масиву: порівнюємо вміст, а не посилання
  const placesKey = places?.join();
  const hasPlaces = Boolean(places);
  const lookRef = useRef({ theme, placesKey });
  const onFailRef = useRef(onFail);
  useEffect(() => { onFailRef.current = onFail; });

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    import('../../lib/vectorLayer').then(({ addVectorLayer }) => {
      if (cancelled) return;
      const layer = addVectorLayer(map, toLook(lookRef.current));
      layerRef.current = layer;
      if (hasPlaces) attachVector(layer.getMaplibreMap());
      timer = setTimeout(() => onFailRef.current(), VECTOR_TIMEOUT_MS);
      layer.getMaplibreMap().once('load', () => clearTimeout(timer));
    }).catch(() => { if (!cancelled) onFailRef.current(); });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (layerRef.current) detachVector(layerRef.current.getMaplibreMap());
      layerRef.current?.remove();
      layerRef.current = null;
    };
  }, [map, hasPlaces]);

  // тему чи фільтр місць змінили на ходу — перефарбовуємо, не перезавантажуючи тайли
  useEffect(() => {
    if (lookRef.current.theme === theme && lookRef.current.placesKey === placesKey) return;
    lookRef.current = { theme, placesKey };
    if (!layerRef.current) return;
    import('../../lib/vectorLayer').then(({ restyleVector }) => {
      if (layerRef.current) restyleVector(layerRef.current, toLook(lookRef.current));
    });
  }, [theme, placesKey]);

  return null;
}

/**
 * Підкладка будь-якої карти застосунку: векторна, а якщо її немає — тайли OSM.
 * places — групи місць, які показати (лише на векторній); без нього місць на карті немає.
 */
export default function BaseMap({ places }) {
  const { resolvedTheme } = usePreferences();
  const [vector, setVector] = useState(() => Boolean(VECTOR_HOST) && hasWebGL());

  if (vector) return <VectorBase theme={resolvedTheme} places={places} onFail={() => setVector(false)} />;
  return <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} />;
}
