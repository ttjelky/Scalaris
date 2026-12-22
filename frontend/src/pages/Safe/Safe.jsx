import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { MapContainer, Marker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import BaseMap from '../../components/Map/BaseMap';
import { ownIcon, gatheringIcon } from '../../components/Map/icons';
import { locale, t } from '../../i18n';
import styles from './Safe.module.css';

/**
 * Публічна сторінка для довіреної людини: де користувач зараз.
 * Без входу; оновлюється кожні 30 с; після кінця активності — «трансляцію завершено».
 */
export default function Safe() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = () => axios.get(`/api/safety/${token}/`)
      .then(({ data: d }) => { if (!cancelled) { setData(d); setError(''); } })
      // мережа могла зникнути на хвилину — не лякаємо близьку людину, спробуємо ще
      .catch((err) => { if (!cancelled && err.response?.status === 404) setError(t('Посилання недійсне.')); });
    load();
    const timer = setInterval(load, 30000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [token]);

  const loc = data?.location;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <p className="label">{t('Scalaris · безпека')}</p>
        {data && (
          <h1 className={styles.title}>
            {data.active ? t('{name} зараз тут', { name: data.username }) : t('{name} завершив(ла) трансляцію', { name: data.username })}
          </h1>
        )}
        {error && <h1 className={styles.title}>{error}</h1>}
        {data?.active && loc && (
          <p className={styles.meta}>
            {t('Оновлено о {time}', { time: new Date(loc.updated_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })}
            {data.activity ? ` · ${data.activity.title}${data.activity.place_name ? `, ${data.activity.place_name}` : ''}` : ''}
          </p>
        )}
      </header>

      {data?.active && loc && (
        <div className={styles.map}>
          <MapContainer center={[loc.latitude, loc.longitude]} zoom={16} className={styles.mapInner} key={`${loc.latitude},${loc.longitude}`}>
            <BaseMap />
            <Marker position={[loc.latitude, loc.longitude]} icon={ownIcon} />
            {data.activity && <Marker position={[data.activity.latitude, data.activity.longitude]} icon={gatheringIcon} />}
          </MapContainer>
        </div>
      )}

      {data?.active && (
        <p className={styles.note}>
          {t('Посилання діє, поки триває активність. Якщо щось не так — подзвони людині.')}
        </p>
      )}
    </div>
  );
}
