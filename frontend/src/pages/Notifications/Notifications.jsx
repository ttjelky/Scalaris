import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getNotifications,
  acceptFriendRequest,
  declineFriendRequest,
  acceptInvitation,
  declineInvitation,
} from '../../api/notifications';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import useNotifications from '../../hooks/useNotifications';
import { formatDurationLong, formatMeters } from '../../utils/activity';
import { parseApiError } from '../../utils/apiErrors';
import { locale, t } from '../../i18n';
// Сповіщення й заблоковані — однакові списки людей, стилі спільні
import styles from '../../styles/listPage.module.css';

const CATEGORY = {
  gathering: { label: 'Збір', tone: 'var(--tone-gathering)' },
  cross: { label: 'Крос', tone: 'var(--tone-cross)' },
  quest: { label: 'Квест', tone: 'var(--tone-quest)' },
  zone: { label: 'Ігрова зона', tone: 'var(--tone-zone)' },
};

function timeAgo(isoString) {
  const seconds = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (seconds < 60) return t('щойно');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('{n} хв тому', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('{n} год тому', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('{n} дн тому', { n: days });
  return new Date(isoString).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

function invitationMeta(activity) {
  if (!activity) return t('запрошує на активність');
  return t('запрошує на «{title}»', { title: activity.title || t(CATEGORY[activity.category]?.label || 'активність') });
}

export default function Notifications() {
  const navigate = useNavigate();
  const { version } = useNotifications();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actingId, setActingId] = useState(null);
  const firstLoad = useRef(true);

  const fetchNotifications = useCallback(() => {
    let cancelled = false;
    // повторні завантаження (новий запит прийшов по сокету) — тихо, без доріжки
    if (firstLoad.current) setLoading(true);
    setError('');

    getNotifications()
      .then(({ data }) => {
        if (!cancelled) setNotifications(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setError(t('Не вдалося завантажити сповіщення.'));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          firstLoad.current = false;
        }
      });

    return () => { cancelled = true; };
  }, []);

  // перший показ + щоразу, коли сокет повідомляє про зміну лічильника
  useEffect(() => fetchNotifications(), [fetchNotifications, version]);

  const handleAction = async (notification, action) => {
    const rawId = notification.id.split('_').pop();
    setActingId(notification.id);
    setActionError('');

    try {
      if (notification.type === 'friend_request') {
        if (action === 'accept') await acceptFriendRequest(rawId);
        else await declineFriendRequest(rawId);
      } else if (notification.type === 'activity_invitation') {
        if (action === 'accept') await acceptInvitation(rawId);
        else await declineInvitation(rawId);
      }

      setNotifications((prev) => prev.filter((n) => n.id !== notification.id));

      if (notification.type === 'activity_invitation' && action === 'accept') {
        // одразу на карту — з розгорнутою активністю
        navigate('/home', { state: { openActivity: notification.activity?.id } });
      }
    } catch (err) {
      const { generalError } = parseApiError(err, { fallback: t('Не вдалося. Спробуй ще раз.') });
      setActionError(generalError);
      // запрошення могло застаріти (активність скасована) — оновимо список
      fetchNotifications();
    } finally {
      setActingId(null);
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

      <main className={styles.content}>
        <h1 className={`page-title ${styles.title}`}>{t('Сповіщення')}</h1>

        {actionError && <p className={styles.actionError} role="alert">{actionError}</p>}

        {loading && (
          <div className={styles.overlayState}>
            <div className="lane" aria-hidden="true">
              <span className="lane__dot" />
            </div>
            <p>{t('Завантажуємо сповіщення…')}</p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.overlayState}>
            <p>{error}</p>
            <button type="button" className={styles.declineBtn} onClick={fetchNotifications}>
              {t('Спробувати ще')}
            </button>
          </div>
        )}

        {!loading && !error && notifications.length === 0 && (
          <div className="empty-state">
            <span className="empty-state__icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M12 4C9.8 4 8 5.8 8 8v2.3c0 .6-.2 1.2-.6 1.7l-.9 1.2c-.3.4-.1.9.4.9h10.2c.5 0 .7-.5.4-.9l-.9-1.2c-.4-.5-.6-1.1-.6-1.7V8c0-2.2-1.8-4-4-4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M10 15.5c.4.7 1.1 1.2 2 1.2s1.6-.5 2-1.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <p className="empty-state__title">{t('Немає нових сповіщень')}</p>
            <p className="empty-state__text">{t('Запрошення на активності та запити у друзі з’являться тут.')}</p>
          </div>
        )}

        {!loading && !error && notifications.length > 0 && (
          <ul className={styles.list}>
            {notifications.map((n) => {
              const isActing = actingId === n.id;
              const isFriendRequest = n.type === 'friend_request';
              const activity = n.activity;
              const category = activity && CATEGORY[activity.category];

              return (
                <li key={n.id} className={styles.card}>
                  <Link to={`/profile/${n.from_user.id}`} className={styles.userLink}>
                    <span className={styles.avatarWrap}>
                      {n.from_user.avatar ? (
                        <img src={n.from_user.avatar} alt={n.from_user.username} className={styles.avatarImg} />
                      ) : (
                        <span className={styles.avatarFallback}>
                          {n.from_user.username?.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </span>
                    <span className={styles.userInfo}>
                      <span className={styles.username}>{n.from_user.username}</span>
                      <span className={styles.meta}>
                        {isFriendRequest ? t('хоче додати вас у друзі') : invitationMeta(activity)}
                      </span>
                      <span className={styles.time}>{timeAgo(n.created_at)}</span>
                    </span>
                  </Link>

                  {/* деталі запрошення — щоб вирішити, не відкриваючи карту */}
                  {!isFriendRequest && activity && (
                    <div className={styles.details}>
                      {category && (
                        <span className={styles.tag} style={{ '--tone': category.tone }}>{t(category.label)}</span>
                      )}
                      {activity.distance_m != null && (
                        <span className={styles.tag}>{t('{d} від тебе', { d: formatMeters(activity.distance_m) })}</span>
                      )}
                      {activity.duration_seconds ? (
                        <span className={styles.tag}>{formatDurationLong(activity.duration_seconds * 1000)}</span>
                      ) : null}
                      {activity.going?.length > 0 && (
                        <span className={styles.tag}>{t('Уже йдуть: {names}', { names: activity.going.join(', ') })}</span>
                      )}
                      {activity.description && <p className={styles.description}>{activity.description}</p>}
                    </div>
                  )}

                  <div className={styles.actions}>
                    <button
                      className={styles.acceptBtn}
                      onClick={() => handleAction(n, 'accept')}
                      type="button"
                      disabled={isActing}
                    >
                      {isActing ? '…' : isFriendRequest ? t('Прийняти') : t('Іду')}
                    </button>
                    <button
                      className={styles.declineBtn}
                      onClick={() => handleAction(n, 'decline')}
                      type="button"
                      disabled={isActing}
                    >
                      {t('Відхилити')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
