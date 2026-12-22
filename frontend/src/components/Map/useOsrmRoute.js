import { useEffect, useMemo, useState } from 'react';

// Публічний пішохідний сервер OpenStreetMap — лише для невеликого навантаження; свій: VITE_OSRM_URL.
// Демо-сервер router.project-osrm.org не годиться: профіль foot він ігнорує й веде автомобільними дорогами.
const OSRM_URL = (import.meta.env?.VITE_OSRM_URL || 'https://routing.openstreetmap.de/routed-foot').replace(/\/+$/, '');

// ~11 м: дрібне тремтіння GPS не має щоразу запитувати маршрут заново
const round = (n) => Number(n.toFixed(4));

export default function useOsrmRoute(from, to, enabled = true) {
  const routeKey = useMemo(() => {
    if (!enabled || !from || !to) return null;
    return `${round(from[0])},${round(from[1])}->${to[0]},${to[1]}`;
  }, [enabled, from, to]);

  const [coords, setCoords] = useState(null);

  useEffect(() => {
    if (!routeKey) { setCoords(null); return; }
    const [fromStr, toStr] = routeKey.split('->');
    const [lat1, lng1] = fromStr.split(',').map(Number);
    const [lat2, lng2] = toStr.split(',').map(Number);
    const url = `${OSRM_URL}/route/v1/foot/${lng1},${lat1};${lng2},${lat2}?geometries=geojson&overview=full`;
    let cancelled = false;

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.code === 'Ok' && data.routes?.length) {
          setCoords(data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]));
        } else {
          setCoords(null);
        }
      })
      .catch(() => { if (!cancelled) setCoords(null); });

    return () => { cancelled = true; };
  }, [routeKey]);

  return coords;
}
