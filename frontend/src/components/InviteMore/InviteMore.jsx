import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/axios';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import useDialog from '../../hooks/useDialog';
import useFriends from '../../hooks/useFriends';
import Avatar from '../Avatar/Avatar';
import styles from './InviteMore.module.css';

// хто займає місце: заявки й ті, хто відмовився чи вийшов, — ні
const TAKES_SPOT = ['pending', 'accepted', 'arrived'];

/** Дозапросити людей у вже створену активність: друзі + хто поруч. */
export default function InviteMore({ activity, nearbyUsers = [], onClose, onInvited }) {
  const friends = useFriends();
  const [selected, setSelected] = useState(() => new Set());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useDialog(onClose);

  const taken = useMemo(
    () => new Set([activity.creator?.id, ...(activity.participants || []).map((p) => p.id)]),
    [activity]
  );
  const max = activity.max_participants || 8;
  const occupied = (activity.participants || []).filter((p) => !p.is_creator && TAKES_SPOT.includes(p.status)).length;
  const slots = Math.max(0, max - occupied);

  // друзі першими, далі незнайомці поруч; без тих, хто вже запрошений
  const candidates = useMemo(() => {
    const byId = new Map();
    friends.forEach((f) => byId.set(f.id, { ...f, isFriend: true }));
    nearbyUsers.forEach((u) => { if (!byId.has(u.id)) byId.set(u.id, u); });
    return [...byId.values()].filter((u) => !taken.has(u.id));
  }, [friends, nearbyUsers, taken]);

  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else if (next.size < slots) next.add(id);
    return next;
  });

  const submit = async () => {
    setSending(true);
    setError('');
    try {
      const { data } = await api.post(`/activities/${activity.id}/invite/`, { participant_ids: [...selected] });
      onInvited(data);
    } catch (err) {
      setError(parseApiError(err, { fallback: t('Не вдалося надіслати запрошення.') }).generalError);
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="invite-title" className={styles.title}>{t('Запросити ще')}</h2>
        <p className={styles.text}>
          {slots > 0
            ? t('Можна додати ще {n}. Запрошувати можна друзів або людей поруч.', { n: slots })
            : t('Усі місця зайняті — максимум {n}.', { n: max })}
        </p>

        <div className={styles.list}>
          {candidates.length === 0 ? (
            <p className={styles.empty}>{t('Поруч нікого, кого ще не запросили.')}</p>
          ) : (
            candidates.map((u) => (
              <button
                key={u.id}
                type="button"
                className={`${styles.row} ${selected.has(u.id) ? styles.rowActive : ''}`}
                onClick={() => toggle(u.id)}
                aria-pressed={selected.has(u.id)}
              >
                <span className={styles.avatar}>
                  <Avatar person={u} />
                </span>
                <span className={styles.name}>
                  {u.username}
                  <span className={styles.meta}>{u.isFriend ? t('друг') : t('поруч')}</span>
                </span>
                <span className={styles.check} aria-hidden="true" />
              </button>
            ))
          )}
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={onClose}>{t('Скасувати')}</button>
          <button type="button" className={styles.submit} onClick={submit} disabled={sending || selected.size === 0}>
            {sending ? t('Надсилаємо…') : t('Запросити ({n})', { n: selected.size })}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
