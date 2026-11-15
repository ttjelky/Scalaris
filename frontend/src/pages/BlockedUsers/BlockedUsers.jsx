import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
// Сповіщення й заблоковані — однакові списки людей, стилі спільні
import styles from '../../styles/listPage.module.css';

import { t } from '../../i18n';
export default function BlockedUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unblockingId, setUnblockingId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .get('/users/blocked/')
      .then(({ data }) => {
        if (cancelled) return;
        setUsers(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => {
        if (!cancelled) setError(t('Не вдалося завантажити список заблокованих.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const onUnblock = async (id) => {
    setUnblockingId(id);
    try {
      await api.delete(`/users/${id}/block/`);
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch {
      setError(t('Не вдалося розблокувати. Спробуй ще раз.'));
    } finally {
      setUnblockingId(null);
    }
  };

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      <PageTopbar />

      <div className={styles.content}>
        <h1 className={`page-title ${styles.title}`}>{t('Заблоковані користувачі')}</h1>

        {loading && (
          <div className={styles.overlayState}>
            <div className="lane" aria-hidden="true">
              <span className="lane__dot" />
            </div>
            <p>{t('Завантажуємо список…')}</p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.overlayState}>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && users.length === 0 && (
          <div className="empty-state">
            <span className="empty-state__icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect x="6" y="11" width="12" height="9" rx="2" stroke="currentColor" strokeWidth="1.8" />
                <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <p className="empty-state__title">{t('Ви ще нікого не заблокували')}</p>
            <p className="empty-state__text">{t('Заблокувати користувача можна на сторінці його профілю.')}</p>
          </div>
        )}

        {!loading && !error && users.length > 0 && (
          <ul className={styles.list}>
            {users.map((u) => (
              <li key={u.id} className={styles.card}>
                <Link to={`/profile/${u.id}`} className={styles.userLink}>
                  <span className={styles.avatarWrap}>
                    {u.avatar ? (
                      <img src={u.avatar} alt={u.username} className={styles.avatarImg} />
                    ) : (
                      <span className={styles.avatarFallback}>{u.username?.slice(0, 1).toUpperCase()}</span>
                    )}
                  </span>
                  <span className={styles.userInfo}>
                    <span className={styles.username}>{u.username}</span>
                    {u.bio && <span className={styles.bio}>{u.bio}</span>}
                  </span>
                </Link>

                <button
                  className={styles.unblockButton}
                  onClick={() => onUnblock(u.id)}
                  type="button"
                  disabled={unblockingId === u.id}
                >
                  {unblockingId === u.id ? '…' : t('Розблокувати')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
