import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { TILE_MAX_ZOOM, TILE_URL, pickerIcon } from '../../lib/mapTiles';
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

export default function ActivityForm({ initialPosition, nearbyUsers = [], onCancel, onCreated, initialOpen = false }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  const [selectedParticipants, setSelectedParticipants] = useState([]);
  // назва, коли, де, відкритість — спільний блок ActivityOptions
  const [options, setOptions] = useState({ ...DEFAULT_OPTIONS, isOpen: initialOpen });
  const [latLng, setLatLng] = useState(initialPosition || null);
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

  const placeMarker = (p) => {
    if (!mapRef.current) return;
    if (markerRef.current) {
      markerRef.current.setLatLng(p);
    } else {
      const icon = pickerIcon();
      markerRef.current = L.marker(p, { draggable: true, ...(icon ? { icon } : {}) }).addTo(mapRef.current);
      markerRef.current.on('dragend', (e) => {
        const q = e.target.getLatLng();
        setLatLng([q.lat, q.lng]);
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

    if (initialPosition) placeMarker(initialPosition);

    const onMapClick = (e) => {
      const { lat, lng } = e.latlng;
      setLatLng([lat, lng]);
      placeMarker([lat, lng]);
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
        // ignore
      }
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    if (!latLng) errs.location = t('Постав мітку на карті.');
    setClientErrors(errs);
    return Object.keys(errs).length === 0;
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
        }
        setClientErrors((s) => ({ ...s, location: undefined }));
      },
      () => {
        setClientErrors((s) => ({ ...s, location: t('Не вдалося отримати поточну позицію.') }));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const body = {
        ...optionsToBody(options, t('Збір')),
        category: 'gathering',
        latitude: latLng[0],
        longitude: latLng[1],
        participant_ids: selectedParticipants,
        geofence_radius_m: 50,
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
        <label>{t('Місце збору')}</label>
        <p className={styles.hint}>{t('Торкнись карти або перетягни точку.')}</p>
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

      <ActivityOptions
        value={options}
        onChange={setOptions}
        errors={clientErrors}
        showPlace
        titlePlaceholder={t('Збір')}
        weatherAt={latLng}
      />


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
          {submitting ? t('Створюємо…') : t('Зібратися')}
        </button>
      </div>
    </form>
  );
}
