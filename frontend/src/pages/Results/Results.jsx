import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapContainer, Marker, Polyline, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { getResults, giveKudos } from '../../api/activities';
import { sendFriendRequest } from '../../api/friends';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import { makeCheckpointIcon } from '../../components/Map/icons';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL } from '../../lib/mapTiles';
import { formatClock } from '../../utils/activity';
import { locale, t } from '../../i18n';
import styles from './Results.module.css';

const MEDALS = ['🥇', '🥈', '🥉'];
const CATEGORY = { gathering: 'Збір', cross: 'Крос', quest: 'Квест' };

function metric(category, row) {
  if (category === 'quest') return t('{n} км', { n: row.distance_km.toFixed(2) });
  if (category === 'cross') {
    if (row.finish_seconds != null) return formatClock(row.finish_seconds * 1000);
    return t('{n} чекп.', { n: row.checkpoints_passed });
  }
  if (row.arrived_seconds != null) return t('на місці за {time}', { time: formatClock(row.arrived_seconds * 1000) });
  return row.status === 'left' ? t('вийшов(ла)') : t('не дійшов(ла)');
}

/** Підсумок активності: місця, час, маршрут, подяки й «додати в друзі». */
export default function Results() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [sent, setSent] = useState(() => new Set());

  useEffect(() => {
    getResults(id)
      .then(({ data: d }) => setData(d))
      .catch(() => setError(t('Не вдалося завантажити результати.')));
  }, [id]);

  const kudos = async (row) => {
    setData((d) => ({
      ...d,
      participants: d.participants.map((p) => (p.id === row.id ? { ...p, kudos_given: true, kudos: p.kudos + (p.kudos_given ? 0 : 1) } : p)),
    }));
    try {
      await giveKudos(id, row.id);
    } catch {
      // нічого страшного — повторно не завадить
    }
  };

  const addFriend = async (row) => {
    setSent((s) => new Set([...s, row.id]));
    try {
      await sendFriendRequest(row.id);
    } catch {
      setSent((s) => { const n = new Set(s); n.delete(row.id); return n; });
    }
  };

  const checkpoints = data?.checkpoints || [];
  const route = checkpoints.map((c) => [c.latitude, c.longitude]);

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true"><span /><span /><span /></div>
      <PageTopbar />
      <main className={styles.content}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {!data && !error && (
          <div className={styles.loading}><div className="lane" aria-hidden="true"><span className="lane__dot" /></div></div>
        )}

        {data && (
          <>
            <p className="label">{t(CATEGORY[data.category] || 'Активність')}{data.started_at ? ` · ${new Date(data.started_at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}` : ''}</p>
            <h1 className={`page-title ${styles.title}`}>{data.title}</h1>

            {route.length > 1 && (
              <div className={styles.map}>
                <MapContainer bounds={route} boundsOptions={{ padding: [24, 24] }} zoomControl={false} attributionControl scrollWheelZoom={false} className={styles.mapInner}>
                  <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} />
                  <Polyline positions={route} pathOptions={{ className: 'map-route', weight: 4, dashArray: '1, 10', lineCap: 'round' }} />
                  {checkpoints.map((c) => (
                    <Marker key={c.id} position={[c.latitude, c.longitude]} icon={makeCheckpointIcon(c.order, false, true)} />
                  ))}
                </MapContainer>
              </div>
            )}

            <ol className={styles.list}>
              {data.participants.map((row, i) => (
                <li key={row.id} className={`${styles.row} ${i < 3 ? styles[`place${i + 1}`] : ''}`}>
                  <button
                    type="button"
                    className={styles.rowMain}
                    onClick={() => setOpen(open === row.id ? null : row.id)}
                    aria-expanded={open === row.id}
                    disabled={data.category !== 'cross'}
                  >
                    <span className={styles.place}>{MEDALS[i] || row.place}</span>
                    <span className={styles.avatar}>
                      {row.avatar ? <img src={row.avatar} alt="" /> : row.username.slice(0, 1).toUpperCase()}
                    </span>
                    <span className={styles.name}>
                      {row.username}
                      {row.suspicious && <span className={styles.warn} title={t('Рухався(лась) надто швидко — схоже на транспорт')}> ⚠</span>}
                      {row.kudos > 0 && <span className={styles.kudosCount}> · 👏 {row.kudos}</span>}
                    </span>
                    <span className={styles.metric}>{metric(data.category, row)}</span>
                  </button>

                  {open === row.id && (
                    <div className={styles.splits}>
                      {row.splits.map((s) => (
                        <span key={s.order} className={styles.split}>
                          {t('Чекпоінт {n}', { n: s.order })}: {s.seconds != null ? formatClock(s.seconds * 1000) : '—'}
                        </span>
                      ))}
                    </div>
                  )}

                  {row.friendship_status !== 'me' && (
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={row.kudos_given ? styles.done : styles.kudos}
                        onClick={() => kudos(row)}
                        disabled={row.kudos_given}
                      >
                        {row.kudos_given ? t('Подяку надіслано') : t('👏 Подякувати')}
                      </button>
                      {row.friendship_status === 'none' && (
                        <button type="button" className={styles.friend} onClick={() => addFriend(row)} disabled={sent.has(row.id)}>
                          {sent.has(row.id) ? t('Запит надіслано') : t('Додати в друзі')}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </main>
    </div>
  );
}
