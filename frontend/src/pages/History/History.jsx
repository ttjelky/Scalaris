import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import { formatDurationLong } from '../../utils/activity';
import { locale, plural, t } from '../../i18n';
import styles from './History.module.css';

const CATEGORY = {
  gathering: { label: 'Збір', tone: 'var(--tone-gathering)' },
  cross: { label: 'Крос', tone: 'var(--tone-cross)' },
  quest: { label: 'Квест', tone: 'var(--tone-quest)' },
};

function resultLine(item) {
  const r = item.my_result;
  if (!r) return item.live_status === 'cancelled' ? t('Скасовано') : t('Завершено');
  if (item.category === 'quest' && r.distance_km != null) {
    return r.place
      ? t('{km} км · {place} місце', { km: r.distance_km.toFixed(2), place: r.place })
      : t('{km} км', { km: r.distance_km.toFixed(2) });
  }
  if (item.category === 'cross' && r.checkpoints_total) {
    return t('Чекпоінти: {a} з {b}', { a: r.checkpoints_passed, b: r.checkpoints_total });
  }
  if (r.status === 'arrived') return t('Ти дійшов(ла)');
  if (r.status === 'left') return t('Ти вийшов(ла) раніше');
  if (r.status === 'declined') return t('Ти відмовився(лась)');
  return item.live_status === 'cancelled' ? t('Скасовано') : t('Завершено');
}

export default function History() {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (p) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/activities/history/', { params: { page: p } });
      setItems((prev) => (p === 1 ? data.results : [...prev, ...data.results]));
      setHasMore(Boolean(data.next));
      setPage(p);
    } catch {
      setError(t('Не вдалося завантажити історію.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(1); }, [load]);

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <PageTopbar />

      <main className={styles.content}>
        <h1 className={`page-title ${styles.title}`}>{t('Історія')}</h1>

        {error && <p className={styles.error} role="alert">{error}</p>}

        {!loading && !error && items.length === 0 && (
          <div className="empty-state">
            <span className="empty-state__icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 8v4l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <p className="empty-state__title">{t('Тут поки порожньо')}</p>
            <p className="empty-state__text">{t('Завершені збори, кроси й квести з’являться тут.')}</p>
          </div>
        )}

        {items.length > 0 && (
          <ol className={styles.list}>
            {items.map((item) => {
              const cat = CATEGORY[item.category] || { label: item.category, tone: 'var(--control)' };
              const date = new Date(item.started_at);
              return (
                <li key={item.id}>
                  <Link to={`/results/${item.id}`} className={styles.item}>
                  <span className={styles.tone} style={{ '--tone': cat.tone }} aria-hidden="true" />
                  <div className={styles.body}>
                    <div className={styles.head}>
                      <span className={styles.name}>{item.title || t(cat.label)}</span>
                      <span className={styles.date}>
                        {date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    <span className={styles.meta}>
                      {t(cat.label)} · {item.creator.username}
                      {' · '}
                      {item.participants_count} {plural(item.participants_count, ['учасник', 'учасники', 'учасників'])}
                      {item.duration_seconds ? ` · ${formatDurationLong(item.duration_seconds * 1000)}` : ''}
                    </span>
                    <span className={`${styles.result} ${item.live_status === 'cancelled' ? styles.cancelled : ''}`}>
                      {resultLine(item)}
                    </span>
                  </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}

        {loading && (
          <div className={styles.loading}>
            <div className="lane" aria-hidden="true"><span className="lane__dot" /></div>
          </div>
        )}

        {hasMore && !loading && (
          <button type="button" className={styles.more} onClick={() => load(page + 1)}>
            {t('Показати ще')}
          </button>
        )}
      </main>
    </div>
  );
}
