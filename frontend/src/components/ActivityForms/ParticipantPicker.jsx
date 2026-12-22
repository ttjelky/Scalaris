import { useMemo, useState } from 'react';
import useFriends from '../../hooks/useFriends';
import { t } from '../../i18n';
import styles from '../../styles/sheetForm.module.css';
import Avatar from '../Avatar/Avatar';
import FieldError from './FieldError';

const FILTERS = [
  { id: 'all', label: 'Усі' },
  { id: 'friends', label: 'Друзі' },
];

/** Кого запросити з тих, хто поруч. */
export default function ParticipantPicker({ nearbyUsers, selected, onToggle, isOpen, error }) {
  const friends = useFriends();
  const [filter, setFilter] = useState('all');

  const friendIds = useMemo(() => new Set(friends.map((f) => f.id)), [friends]);
  const users = filter === 'friends' ? nearbyUsers.filter((u) => friendIds.has(u.id)) : nearbyUsers;

  return (
    <div className={styles.field}>
      <label>{t('Учасники')}</label>
      <p className={styles.hint}>
        {isOpen ? t('Можна нікого не кликати — приєднаються самі.') : t('Від 1 до 8 — друзі або люди поруч.')}
      </p>
      <div className={styles.filterToggle}>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`${styles.filterBtn} ${filter === f.id ? styles.filterBtnActive : ''}`}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
          >
            {t(f.label)}
          </button>
        ))}
      </div>
      <div className={styles.participantsList}>
        {users.length === 0 && (
          <div className={styles.empty}>
            {filter === 'friends' ? t('Немає друзів поруч') : t('Немає доступних користувачів поруч')}
          </div>
        )}
        {users.map((u) => {
          const active = selected.includes(u.id);
          return (
            <button
              type="button"
              key={u.id}
              className={`${styles.participant} ${active ? styles.participantActive : ''}`}
              onClick={() => onToggle(u.id)}
              aria-pressed={active}
            >
              <Avatar person={u} img={styles.participantAvatarImg} fallback={styles.participantAvatar} />
              {u.username}
            </button>
          );
        })}
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
}
