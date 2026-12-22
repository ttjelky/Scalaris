import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { getResults, giveKudos } from '../../api/activities';
import { sendFriendRequest } from '../../api/friends';
import Avatar from '../../components/Avatar/Avatar';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import { activityLabel, hasCheckpoints } from '../../lib/activities';
import { headline, metric } from '../../lib/results';
import { makeStoryImage } from '../../lib/storyImage';
import { formatClock } from '../../utils/activity';
import { locale, t } from '../../i18n';
import ResultHero from './ResultHero';
import RouteMap from './RouteMap';
import StoryDialog from './StoryDialog';
import styles from './Results.module.css';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Підсумок активності: місця, час, маршрут, подяки й «додати в друзі». */
export default function Results() {
  const { id } = useParams();
  const { state } = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [sent, setSent] = useState(() => new Set());
  const [story, setStory] = useState(null);
  const [storyState, setStoryState] = useState('idle'); // 'idle' | 'busy' | 'failed'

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

  const me = data?.participants.find((row) => row.friendship_status === 'me');
  const mine = me ? headline(data, me) : null;
  const tone = `--pin-${data?.category}`;
  const date = data?.started_at
    ? new Date(data.started_at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })
    : '';

  const checkpointName = (order) => data.checkpoints.find((c) => c.order === order)?.name
    || t('Чекпоінт {n}', { n: order });

  const openStory = async () => {
    setStoryState('busy');
    try {
      setStory(await makeStoryImage({
        route: data.my_track.length > 1 || data.category === 'hunt'
          ? data.my_track
          : data.checkpoints.map((c) => [c.latitude, c.longitude]),
        value: mine.format(mine.value),
        caption: mine.caption,
        title: data.title,
        date,
        tone,
      }));
      setStoryState('idle');
    } catch {
      setStoryState('failed');
    }
  };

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
            <p className="label">{[t(activityLabel(data)), date].filter(Boolean).join(' · ')}</p>
            <h1 className={`page-title ${styles.title}`}>{data.title}</h1>

            {mine && (
              <ResultHero
                headline={mine}
                place={me.place}
                total={data.participants.length}
                tone={tone}
                celebrate={Boolean(state?.justFinished)}
              />
            )}

            <RouteMap
              track={data.my_track}
              checkpoints={data.checkpoints}
              point={data.point}
              category={data.category}
              kind={data.kind}
              passedOrders={new Set((me?.splits || []).filter((s) => s.seconds != null).map((s) => s.order))}
            />

            {mine && (
              <button type="button" className={styles.storyButton} onClick={openStory} disabled={storyState === 'busy'}>
                {storyState === 'busy' ? t('Малюємо…') : t('Картинка для сторіс')}
              </button>
            )}
            {storyState === 'failed' && <p className={styles.error} role="alert">{t('Не вдалося намалювати картинку.')}</p>}

            <ol className={styles.list}>
              {data.participants.map((row, i) => (
                <li key={row.id} className={`${styles.row} ${i < 3 ? styles[`place${i + 1}`] : ''}`}>
                  <button
                    type="button"
                    className={styles.rowMain}
                    onClick={() => setOpen(open === row.id ? null : row.id)}
                    aria-expanded={open === row.id}
                    disabled={!hasCheckpoints(data.category)}
                  >
                    <span className={styles.place}>{MEDALS[i] || row.place}</span>
                    <Avatar person={row} img={styles.avatar} fallback={styles.avatar} />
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
                          {checkpointName(s.order)}: {s.seconds != null ? formatClock(s.seconds * 1000) : '—'}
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
      {story && <StoryDialog blob={story} onClose={() => setStory(null)} />}
    </div>
  );
}
