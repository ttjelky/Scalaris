import { useEffect, useRef, useState } from 'react';
import { TileLayer, useMap } from 'react-leaflet';
import { getLang } from '../../i18n';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL, VECTOR_HOST } from '../../lib/mapTiles';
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

/** Векторна підкладка в кольорах бренду; не вийшло — onFail */
function VectorBase({ theme, onFail }) {
  const map = useMap();
  const layerRef = useRef(null);
  const themeRef = useRef(theme);
  const onFailRef = useRef(onFail);
  useEffect(() => { onFailRef.current = onFail; });

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    import('../../lib/vectorLayer').then(({ createVectorLayer }) => {
      if (cancelled) return;
      const layer = createVectorLayer({ theme: themeRef.current, lang: getLang() });
      layerRef.current = layer;
      layer.addTo(map);
      timer = setTimeout(() => onFailRef.current(), VECTOR_TIMEOUT_MS);
      layer.getMaplibreMap().once('load', () => clearTimeout(timer));
    }).catch(() => { if (!cancelled) onFailRef.current(); });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      layerRef.current?.remove();
      layerRef.current = null;
    };
  }, [map]);

  // тему змінили на ходу — перефарбовуємо, не перезавантажуючи тайли
  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    if (!layerRef.current) return;
    import('../../lib/vectorLayer').then(({ setVectorTheme }) => {
      if (layerRef.current) setVectorTheme(layerRef.current, { theme, lang: getLang() });
    });
  }, [theme]);

  return null;
}

/** Підкладка будь-якої карти застосунку: векторна, а якщо її немає — тайли OSM. */
export default function BaseMap() {
  const { resolvedTheme } = usePreferences();
  const [vector, setVector] = useState(() => Boolean(VECTOR_HOST) && hasWebGL());

  if (vector) return <VectorBase theme={resolvedTheme} onFail={() => setVector(false)} />;
  return <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} />;
}
