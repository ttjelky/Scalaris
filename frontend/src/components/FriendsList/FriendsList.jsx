import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFriends } from '../../api/friends';
import { t } from '../../i18n';
import styles from './FriendsList.module.css';

// спершу показуємо кількох — довгий список не витісняє решту профілю
const PREVIEW = 6;

export default function FriendsList() {
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    getFriends()
      .then(({ data }) => {
        if (cancelled) return;
        setFriends(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => {
        if (!cancelled) setError(t('Не вдалося завантажити список друзів.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>
        {t('Друзі')}{friends.length > 0 && <span className={styles.count}> · {friends.length}</span>}
      </h2>

      {loading && (
        <div className={styles.state}>
          <div className="lane" aria-hidden="true">
            <span className="lane__dot" />
          </div>
          <p>{t('Завантажуємо…')}</p>
        </div>
      )}

      {!loading && error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {!loading && !error && friends.length === 0 && (
        <p className={styles.empty}>{t('Поки немає друзів. Додай когось із людей поруч.')}</p>
      )}

      {!loading && !error && friends.length > 0 && (
        <ul className={styles.list}>
          {(showAll ? friends : friends.slice(0, PREVIEW)).map((friend) => (
            <li key={friend.id} className={styles.card}>
              <Link to={`/profile/${friend.id}`} className={styles.userLink}>
                <span className={styles.avatarWrap}>
                  {friend.avatar ? (
                    <img src={friend.avatar} alt={friend.username} className={styles.avatarImg} />
                  ) : (
                    <span className={styles.avatarFallback}>
                      {friend.username?.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </span>
                <span className={styles.userInfo}>
                  <span className={styles.username}>{friend.username}</span>
                  {friend.bio && <span className={styles.bio}>{friend.bio}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!showAll && friends.length > PREVIEW && (
        <button type="button" className={styles.more} onClick={() => setShowAll(true)}>
          {t('Показати всіх ({n})', { n: friends.length })}
        </button>
      )}
    </section>
  );
}
