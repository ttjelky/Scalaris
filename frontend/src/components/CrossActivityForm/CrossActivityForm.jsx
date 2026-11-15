import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import { TILE_MAX_ZOOM, TILE_URL, ACCENT, checkpointPickerIcon } from '../../lib/mapTiles';
import api from '../../api/axios';
import { getFriends } from '../../api/friends';
// Усі чотири форми активностей мають один вигляд — стилі спільні
import styles from '../../styles/sheetForm.module.css';
import ActivityOptions from '../ActivityOptions/ActivityOptions';
import { DEFAULT_OPTIONS, optionsToBody, validateOptions } from '../../lib/activityOptions';

import { mapActivityErrors } from '../../utils/formErrors';

import { t } from '../../i18n';
function ErrorIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M12 8V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16.2" r="1.1" fill="currentColor" />
    </svg>
  );
}

// Пастелі бренду по колу: лайм, блакитний, персиковий, ліловий, рожевий
const CHECKPOINT_COLORS = [
  '#c6f135', '#c2effd', '#feedd5', '#d4d5ec',
  '#f4c1cf', '#e3f5a6', '#9fe3f7', '#fbd9a8',
];

export default function CrossActivityForm({ initialPosition, nearbyUsers = [], onCancel, onCreated }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const polylineRef = useRef(null);

  const [selectedParticipants, setSelectedParticipants] = useState([]);
  // назва, коли, де, відкритість — спільний блок ActivityOptions
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [checkpoints, setCheckpoints] = useState([]);
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [noTimeLimit, setNoTimeLimit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState(null);
  const [clientErrors, setClientErrors] = useState({});
  const [friends, setFriends] = useState([]);
  const [participantFilter, setParticipantFilter] = useState('all');

  useEffect(() => {
    let cancelled = false;
    getFriends()
      .then(({ data }) => {
        if (!cancelled) {
          setFriends(Array.isArray(data) ? data : data.results || []);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const friendIdSet = useMemo(() => new Set(friends.map((f) => f.id)), [friends]);

  const displayedUsers = participantFilter === 'friends'
    ? nearbyUsers.filter((u) => friendIdSet.has(u.id))
    : nearbyUsers;

  const placeCheckpointMarker = useCallback((cp, index) => {
    if (!mapRef.current) return null;
    const color = CHECKPOINT_COLORS[index % CHECKPOINT_COLORS.length];
    const icon = checkpointPickerIcon(index, color);
    const marker = L.marker([cp.latitude, cp.longitude], { draggable: true, ...(icon ? { icon } : {}) }).addTo(mapRef.current);
    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      setCheckpoints((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], latitude: pos.lat, longitude: pos.lng };
        return next;
      });
    });
    return marker;
  }, []);

  const updatePolyline = useCallback((cps) => {
    if (!mapRef.current) return;
    if (polylineRef.current) {
      mapRef.current.removeLayer(polylineRef.current);
    }
    if (cps.length >= 2) {
      polylineRef.current = L.polyline(
        cps.map((c) => [c.latitude, c.longitude]),
        { color: ACCENT, weight: 3, dashArray: '8 8', opacity: 0.9 }
      ).addTo(mapRef.current);
    }
  }, []);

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

    const onMapClick = (e) => {
      const { lat, lng } = e.latlng;
      setCheckpoints((prev) => [...prev, { latitude: lat, longitude: lng, radius_m: 30 }]);
      setClientErrors((s) => ({ ...s, checkpoints: undefined }));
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
        // ignore
      }
      mapRef.current = null;
      markersRef.current = [];
      polylineRef.current = null;
    };
  // карту створюємо один раз на монтування; початкова позиція далі не змінюється
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    markersRef.current.forEach((m) => {
      try { mapRef.current.removeLayer(m); } catch { /* layer may already be removed */ }
    });
    markersRef.current = checkpoints.map((cp, i) => placeCheckpointMarker(cp, i));
    updatePolyline(checkpoints);
  }, [checkpoints, placeCheckpointMarker, updatePolyline]);

  const removeCheckpoint = (index) => {
    setCheckpoints((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleParticipant = (id) => {
    setSelectedParticipants((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setClientErrors((s) => ({ ...s, participants: undefined }));
  };

  const validate = () => {
    const errs = {};
    // відкриту можна створити без запрошень — люди приєднаються самі
    if (selectedParticipants.length < 1 && !options.isOpen) errs.participants = t('Обери хоча б одного учасника або зроби активність відкритою.');
    const limit = options.isOpen ? options.maxParticipants : 8;
    if (selectedParticipants.length > limit) errs.participants = t('Запрошених більше, ніж місць ({n}).', { n: limit });
    Object.assign(errs, validateOptions(options, t));
    if (checkpoints.length < 2) errs.checkpoints = t('Потрібно мінімум 2 чекпоінти — торкнись карти.');
    if (!noTimeLimit && durationMinutes < 1) errs.duration = t('Мінімальна тривалість — 1 хвилина.');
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
        ...optionsToBody(options, t('Крос')),
        category: 'cross',
        latitude: checkpoints[0].latitude,
        longitude: checkpoints[0].longitude,
        participant_ids: selectedParticipants,
        geofence_radius_m: 50,
        ...(noTimeLimit ? {} : { duration_seconds: durationMinutes * 60 }),
        checkpoints_data: checkpoints.map((cp, i) => ({
          latitude: cp.latitude,
          longitude: cp.longitude,
          order: i + 1,
          radius_m: cp.radius_m,
        })),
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
        <label>{t('Маршрут')}</label>
        <p className={styles.hint}>{t('Торкнись карти, щоб додати чекпоінт. Мінімум два, тягни, щоб посунути.')}</p>
        <div className={styles.mapPreview} ref={mapContainerRef} />
        {checkpoints.length > 0 && (
          <div className={styles.checkpointList}>
            {checkpoints.map((cp, i) => (
              <div key={i} className={styles.checkpointChip}>
                <span
                  className={styles.checkpointDot}
                  style={{ background: CHECKPOINT_COLORS[i % CHECKPOINT_COLORS.length] }}
                />
                <span className={styles.checkpointLabel}>{i + 1}</span>
                <button
                  type="button"
                  className={styles.checkpointRemove}
                  onClick={() => removeCheckpoint(i)}
                  aria-label={t('Видалити чекпоінт {n}', { n: i + 1 })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {clientErrors.checkpoints && (
          <div className={styles.fieldError}><ErrorIcon />{clientErrors.checkpoints}</div>
        )}
      </div>

      <ActivityOptions
        value={options}
        onChange={setOptions}
        errors={clientErrors}
        titlePlaceholder={t('Крос')}
        weatherAt={checkpoints[0] ? [checkpoints[0].latitude, checkpoints[0].longitude] : initialPosition}
      />

      <div className={styles.field}>
        <label>{t('Тривалість')}</label>
        <label className={styles.noTimeLimitToggle}>
          <input
            type="checkbox"
            checked={noTimeLimit}
            onChange={(e) => setNoTimeLimit(e.target.checked)}
          />
          {t('Без обмеження часу')}
        </label>
        {!noTimeLimit && (
          <>
            <div className={styles.durationRow}>
              {[5, 10, 15, 20, 30, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`${styles.durationPill} ${durationMinutes === m ? styles.durationPillActive : ''}`}
                  onClick={() => setDurationMinutes(m)}
                >
                  {m >= 60 ? t('{n} год', { n: m / 60 }) : t('{n} хв', { n: m })}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={1440}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className={styles.durationInput}
            />
          </>
        )}
        {clientErrors.duration && (
          <div className={styles.fieldError}><ErrorIcon />{clientErrors.duration}</div>
        )}
      </div>

      <div className={styles.field}>
        <label>{t('Учасники')}</label>
        <p className={styles.hint}>{options.isOpen ? t('Можна нікого не кликати — приєднаються самі.') : t('Від 1 до 8 — друзі або люди поруч.')}</p>
        <div className={styles.filterToggle}>
          <button
            type="button"
            className={`${styles.filterBtn} ${participantFilter === 'all' ? styles.filterBtnActive : ''}`}
            onClick={() => setParticipantFilter('all')}
          >
            {t('Усі')}
          </button>
          <button
            type="button"
            className={`${styles.filterBtn} ${participantFilter === 'friends' ? styles.filterBtnActive : ''}`}
            onClick={() => setParticipantFilter('friends')}
          >
            {t('Друзі')}
          </button>
        </div>
        <div className={styles.participantsList}>
          {displayedUsers.length === 0 && (
            <div className={styles.empty}>
              {participantFilter === 'friends'
                ? t('Немає друзів поруч')
                : t('Немає доступних користувачів поруч')}
            </div>
          )}
          {displayedUsers.map((u) => {
            const active = selectedParticipants.includes(u.id);
            return (
              <button
                type="button"
                key={u.id}
                className={`${styles.participant} ${active ? styles.participantActive : ''}`}
                onClick={() => toggleParticipant(u.id)}
                aria-pressed={active}
              >
                {u.avatar ? (
                  <img src={u.avatar} alt="" className={styles.participantAvatarImg} />
                ) : (
                  <span className={styles.participantAvatar}>{u.username?.slice(0, 1).toUpperCase()}</span>
                )}
                {u.username}
              </button>
            );
          })}
        </div>
        {clientErrors.participants && <div className={styles.fieldError}><ErrorIcon />{clientErrors.participants}</div>}
      </div>

      {errors && (
        <div className={styles.serverErrors} role="alert">{errors}</div>
      )}

      <div className={styles.actions}>
        <button type="button" onClick={onCancel} className={styles.cancelBtn}>{t('Скасувати')}</button>
        <button type="submit" className={styles.submitBtn} disabled={submitting}>
          {submitting ? t('Створюємо…') : t('Створити крос')}
        </button>
      </div>
    </form>
  );
}
