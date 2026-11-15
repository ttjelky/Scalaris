import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../../api/axios';
import { t } from '../../../i18n';

// Радіус «поруч» (км). Сервер обрізає все, що більше 10.
export const NEARBY_RADIUS_KM = 5;

// Позицію шлемо не частіше ніж раз на SEND_EVERY_MS, але одразу — якщо людина
// відійшла більш ніж на SEND_DISTANCE_M (важливо для чекпоінтів і квесту).
const SEND_EVERY_MS = 10000;
const SEND_DISTANCE_M = 15;
// Людей і зони поруч оновлюємо за таймером — навіть коли сам стоїш на місці,
// інші рухаються. Раніше список оновлювався лише від твого руху.
const POLL_EVERY_MS = 15000;

function metersBetween([lat1, lng1], [lat2, lng2]) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/**
 * Стежить за геопозицією, синхронізує її з сервером і тримає свіжими
 * людей та ігрові зони поруч.
 *
 * @param {boolean} isAuthenticated
 */
export default function useGeoTracking(isAuthenticated) {
  const [position, setPosition] = useState(null);
  const [nearbyUsers, setNearbyUsers] = useState([]);
  const [activeZones, setActiveZones] = useState([]);
  const [openActivities, setOpenActivities] = useState([]);
  const [hiddenZoneIds, setHiddenZoneIds] = useState(new Set());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const authRef = useRef(isAuthenticated);
  const positionRef = useRef(null);
  const lastSent = useRef({ at: 0, pos: null });

  useEffect(() => {
    authRef.current = isAuthenticated;
  }, [isAuthenticated]);

  const refreshNearby = useCallback(async () => {
    const pos = positionRef.current;
    if (!pos || !authRef.current) return;
    const params = { lat: pos[0], lng: pos[1], radius: NEARBY_RADIUS_KM };

    try {
      const { data } = await api.get('/activities/locations/nearby/', { params });
      setNearbyUsers(Array.isArray(data) ? data : []);
    } catch {
      // лишаємо попередній список, щоб карта не «блимала» порожнечею
    }

    try {
      // відкриті активності поруч — до них можна приєднатися з карти
      const { data } = await api.get('/activities/open/nearby/', { params: { ...params, radius: 10 } });
      setOpenActivities(Array.isArray(data) ? data : []);
    } catch {
      // лишаємо попередні
    }

    try {
      const { data } = await api.get('/activities/zones/nearby/', { params });
      const zones = Array.isArray(data) ? data : (data.zones || []);
      setActiveZones(zones);
      const serverHiddenIds = data.hidden_ids || [];
      if (serverHiddenIds.length > 0) {
        setHiddenZoneIds((prev) => new Set([...prev, ...serverHiddenIds]));
      }
    } catch {
      // те саме
    }
  }, []);

  const sendPosition = useCallback(async (pos, force = false) => {
    if (!authRef.current) return;
    const now = Date.now();
    const { at, pos: prev } = lastSent.current;
    const moved = prev ? metersBetween(prev, pos) : Infinity;
    if (!force && now - at < SEND_EVERY_MS && moved < SEND_DISTANCE_M) return;
    lastSent.current = { at: now, pos };
    try {
      await api.post('/activities/locations/', { latitude: pos[0], longitude: pos[1] });
    } catch {
      // наступна спроба — з наступним рухом
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError(t('Цей браузер не підтримує визначення геопозиції.'));
      setLoading(false);
      return undefined;
    }

    let didRespond = false;
    let firstFix = true;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        didRespond = true;
        const next = [pos.coords.latitude, pos.coords.longitude];
        positionRef.current = next;
        setPosition(next);
        setError('');
        setLoading(false);

        sendPosition(next, firstFix);
        if (firstFix) {
          firstFix = false;
          refreshNearby();
        }
      },
      (err) => {
        didRespond = true;
        setLoading(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? t('Доступ до геопозиції заборонено. Дозволь його в налаштуваннях браузера, щоб зʼявитися на карті.')
            : t('Не вдалося визначити місцезнаходження. Перевір, чи увімкнена геолокація.')
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    const fallback = setTimeout(() => {
      if (!didRespond) {
        setLoading(false);
        setError(t('Не вдалося швидко визначити місцезнаходження. Спробуйте оновити сторінку або дозволити геолокацію.'));
      }
    }, 12000);

    // фонове оновлення людей і зон; у прихованій вкладці не опитуємо
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') refreshNearby();
    }, POLL_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshNearby();
        if (positionRef.current) sendPosition(positionRef.current, true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearTimeout(fallback);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      try {
        navigator.geolocation.clearWatch(watchId);
      } catch {
        // ignore
      }
    };
  }, [refreshNearby, sendPosition]);

  return {
    position,
    error,
    loading,
    nearbyUsers,
    activeZones,
    setActiveZones,
    hiddenZoneIds,
    setHiddenZoneIds,
    refreshNearby,
    openActivities,
  };
}
