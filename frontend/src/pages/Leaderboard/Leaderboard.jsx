import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLeaderboard } from '../../api/activities';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import { locale, plural, t } from '../../i18n';
import styles from './Leaderboard.module.css';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Рейтинг тижня серед друзів: активності й кілометри з понеділка. */
export default function Leaderboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getLeaderboard().then(({ data: d }) => setData(d)).catch(() => setError(t('Не вдалося завантажити рейтинг.')));
  }, []);

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true"><span /><span /><span /></div>
      <PageTopbar />
      <main className={styles.content}>
        <h1 className={`page-title ${styles.title}`}>{t('Рейтинг тижня')}</h1>
        {data && (
          <p className={styles.lead}>
            {t('Серед друзів з {date}. 10 балів за активність, 5 — за кілометр у квестах.', {
              date: new Date(data.since).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }),
            })}
          </p>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}

        {data && data.rows.length <= 1 && (
          <div className="empty-state">
            <p className="empty-state__title">{t('Тут поки лише ти')}</p>
            <p className="empty-state__text">{t('Додай друзів — і змагайтеся щотижня.')}</p>
          </div>
        )}

        {data && data.rows.length > 1 && (
          <ol className={styles.list}>
            {data.rows.map((row, i) => (
              <li key={row.id} className={`${styles.row} ${row.is_me ? styles.me : ''}`}>
                <span className={styles.place}>{row.score > 0 ? (MEDALS[i] || row.place) : '·'}</span>
                <Link to={`/profile/${row.id}`} className={styles.who}>
                  <span className={styles.avatar}>
                    {row.avatar ? <img src={row.avatar} alt="" /> : row.username.slice(0, 1).toUpperCase()}
                  </span>
                  <span className={styles.name}>
                    {row.username}{row.is_me ? ` · ${t('ти')}` : ''}
                    <span className={styles.meta}>
                      {row.activities} {plural(row.activities, ['активність', 'активності', 'активностей'])}
                      {row.km > 0 ? ` · ${t('{n} км', { n: row.km })}` : ''}
                    </span>
                  </span>
                </Link>
                <span className={styles.score}>{row.score}</span>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  );
}
