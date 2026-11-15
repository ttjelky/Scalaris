import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { TILE_MAX_ZOOM, TILE_URL, pickerIcon, ACCENT } from '../../lib/mapTiles';
import api from '../../api/axios';
// Усі чотири форми активностей мають один вигляд — стилі спільні
import styles from '../../styles/sheetForm.module.css';
import { mapActivityErrors } from '../../utils/formErrors';

import { t } from '../../i18n';
const MIN_RADIUS = 20;
const MAX_RADIUS = 500;
const DEFAULT_RADIUS = 80;

function ErrorIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M12 8V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16.2" r="1.1" fill="currentColor" />
    </svg>
  );
}

export default function GameZoneForm({ initialPosition, onCancel, onCreated }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [radius, setRadius] = useState(DEFAULT_RADIUS);
  const [isFriendsOnly, setIsFriendsOnly] = useState(false);
  const [latLng, setLatLng] = useState(initialPosition || null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState(null);
  const [clientErrors, setClientErrors] = useState({});

  const updateCircle = (pos, r) => {
    if (!mapRef.current) return;
    if (circleRef.current) {
      circleRef.current.setLatLng(pos);
      circleRef.current.setRadius(r);
    } else {
      circleRef.current = L.circle(pos, {
        radius: r,
        color: ACCENT,
        fillColor: ACCENT,
        fillOpacity: 0.18,
        weight: 2,
      }).addTo(mapRef.current);
    }
  };

  const placeMarker = (p) => {
    if (!mapRef.current) return;
    if (markerRef.current) {
      markerRef.current.setLatLng(p);
    } else {
      const icon = pickerIcon();
      markerRef.current = L.marker(p, { draggable: true, ...(icon ? { icon } : {}) }).addTo(mapRef.current);
      markerRef.current.on('dragend', (e) => {
        const q = e.target.getLatLng();
        const pos = [q.lat, q.lng];
        setLatLng(pos);
        updateCircle(pos, radius);
      });
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;

    mapRef.current = L.map(mapContainerRef.current, {
      center: initialPosition || [50.4501, 30.5234],
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer(TILE_URL, {
      maxZoom: TILE_MAX_ZOOM,
    }).addTo(mapRef.current);

    if (initialPosition) {
      placeMarker(initialPosition);
      updateCircle(initialPosition, radius);
    }

    const onMapClick = (e) => {
      const { lat, lng } = e.latlng;
      const pos = [lat, lng];
      setLatLng(pos);
      placeMarker(pos);
      updateCircle(pos, radius);
      setClientErrors((s) => ({ ...s, location: undefined }));
    };
    mapRef.current.on('click', onMapClick);

    const resizeTimer = setTimeout(() => {
      mapRef.current && mapRef.current.invalidateSize();
    }, 360);

    return () => {
      clearTimeout(resizeTimer);
      try {
        mapRef.current.off();
        mapRef.current.remove();
      } catch {
        /* ignore */
      }
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  // карту створюємо один раз на монтування; початкова позиція далі не змінюється
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRadiusChange = (val) => {
    const r = Number(val);
    setRadius(r);
    if (latLng) updateCircle(latLng, r);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setClientErrors((s) => ({ ...s, location: t('Геолокація недоступна в цьому браузері.') }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = [pos.coords.latitude, pos.coords.longitude];
        setLatLng(p);
        if (mapRef.current) {
          mapRef.current.setView(p, 15);
          placeMarker(p);
          updateCircle(p, radius);
        }
        setClientErrors((s) => ({ ...s, location: undefined }));
      },
      () => {
        setClientErrors((s) => ({ ...s, location: t('Не вдалося отримати поточну позицію.') }));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const validate = () => {
    const errs = {};
    if (!latLng) errs.location = t('Постав мітку на карті.');
    if (!title.trim()) errs.title = t('Введіть назву зони.');
    setClientErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const body = {
        title: title.trim(),
        description: description.trim(),
        schedule: schedule.trim(),
        category: 'zone',
        latitude: latLng[0],
        longitude: latLng[1],
        started_at: new Date().toISOString(),
        geofence_radius_m: radius,
        is_friends_only: isFriendsOnly,
      };

      const { data } = await api.post('/activities/', body);
      if (onCreated) onCreated(data);
    } catch (err) {
      // помилки — під свої поля; решта — одним рядком над кнопками
      const { fields, general } = mapActivityErrors(err);
      setClientErrors((prev) => ({ ...prev, ...fields }));
      setErrors(general);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.field}>
        <label>{t('Назва зони')}</label>
        <input
          type="text"
          placeholder={t('Напр. Баскетбольне поле')}
          value={title}
          onChange={(e) => { setTitle(e.target.value); setClientErrors((s) => ({ ...s, title: undefined })); }}
          maxLength={120}
        />
        {clientErrors.title && <div className={styles.fieldError}><ErrorIcon />{clientErrors.title}</div>}
      </div>

      <div className={styles.field}>
        <label>{t('Опис')}</label>
        <textarea
          placeholder={t('Що тут відбувається?')}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className={styles.textarea}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="zone-schedule">{t('Коли тут грають')}</label>
        <input
          id="zone-schedule"
          type="text"
          maxLength={120}
          placeholder={t('Напр. щовечора о 19:00')}
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
        />
      </div>

      <div className={styles.field}>
        <label>{t('Місце на карті')}</label>
        <div className={styles.mapPreview} ref={mapContainerRef} />
        <div className={styles.mapActions}>
          <button type="button" className={styles.locationBtn} onClick={handleUseMyLocation}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
              <path d="M12 2V5M12 19V22M2 12H5M19 12H22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {t('Моя позиція')}
          </button>
          {latLng && (
            <span className={styles.coordsHint}>
              {latLng[0].toFixed(5)}, {latLng[1].toFixed(5)}
            </span>
          )}
        </div>
        {clientErrors.location && <div className={styles.fieldError}><ErrorIcon />{clientErrors.location}</div>}
      </div>

      <div className={styles.field}>
        <label>{t('Радіус: {n} м', { n: radius })}</label>
        <input
          type="range"
          min={MIN_RADIUS}
          max={MAX_RADIUS}
          step={10}
          value={radius}
          onChange={(e) => handleRadiusChange(e.target.value)}
          className={styles.slider}
        />
        <div className={styles.radiusLabels}>
          <span>{t('{n} м', { n: MIN_RADIUS })}</span>
          <span>{t('{n} м', { n: MAX_RADIUS })}</span>
        </div>
      </div>

      <div className={styles.field}>
        <label>{t('Кому видно')}</label>
        <button
          type="button"
          className={`${styles.toggleBtn} ${isFriendsOnly ? styles.toggleBtnActive : ''}`}
          onClick={() => setIsFriendsOnly((v) => !v)}
        >
          {isFriendsOnly ? t('Тільки друзі') : t('Для всіх')}
        </button>
      </div>

      {errors && (
        <div className={styles.serverErrors} role="alert">{errors}</div>
      )}

      <div className={styles.actions}>
        <button type="button" onClick={onCancel} className={styles.cancelBtn}>{t('Скасувати')}</button>
        <button type="submit" className={styles.submitBtn} disabled={submitting}>
          {submitting ? t('Створюємо…') : t('Створити зону')}
        </button>
      </div>
    </form>
  );
}
