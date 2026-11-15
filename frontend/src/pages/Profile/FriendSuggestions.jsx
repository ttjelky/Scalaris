import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSuggestions } from '../../api/activities';
import { sendFriendRequest } from '../../api/friends';
import { plural, t } from '../../i18n';
import styles from './FriendSuggestions.module.css';

/** «Можливо, ви знайомі» — люди зі спільних активностей, ще не друзі. */
export default function FriendSuggestions() {
  const [people, setPeople] = useState([]);
  const [sent, setSent] = useState(() => new Set());

  useEffect(() => {
    getSuggestions().then(({ data }) => setPeople(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  if (people.length === 0) return null;

  const add = async (id) => {
    setSent((s) => new Set([...s, id]));
    try {
      await sendFriendRequest(id);
    } catch {
      setSent((s) => { const n = new Set(s); n.delete(id); return n; });
    }
  };

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{t('Можливо, ви знайомі')}</h2>
      <ul className={styles.list}>
        {people.map((p) => (
          <li key={p.id} className={styles.row}>
            <Link to={`/profile/${p.id}`} className={styles.who}>
              <span className={styles.avatar}>{p.avatar ? <img src={p.avatar} alt="" /> : p.username.slice(0, 1).toUpperCase()}</span>
              <span className={styles.name}>
                {p.username}
                <span className={styles.meta}>
                  {t('разом: {n} {what}', {
                    n: p.activities_together,
                    what: plural(p.activities_together, ['активність', 'активності', 'активностей']),
                  })}
                </span>
              </span>
            </Link>
            <button type="button" className={styles.add} onClick={() => add(p.id)} disabled={sent.has(p.id)}>
              {sent.has(p.id) ? t('Надіслано') : t('Додати')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
