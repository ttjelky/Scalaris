import { participantStatus } from '../../utils/activity';
import { plural, t } from '../../i18n';
import useActivitySocket from '../../hooks/useActivitySocket';
import ActivityChat from '../ActivityChat/ActivityChat';
import Avatar from '../Avatar/Avatar';
import styles from '../BottomSheet/BottomSheet.module.css';

/**
 * Ігрова зона: хто тут зараз (за геозоною), розклад, чат зони.
 * Чат відкривається тим, хто був у зоні за останню добу, — щоб писали ті,
 * хто справді тут грає, а не будь-хто з міста.
 */
export default function ZonePanel({ selectedZone, isZoneCreator, deleting, onHide, onDelete, currentUser, position }) {
  const participants = selectedZone.participants || [];
  // сокет зони відкритий лише тим, хто може читати її чат
  const { incomingMessages, syncVersion } = useActivitySocket(selectedZone.me_present ? selectedZone.id : null);
  const live = selectedZone.present_count > 0;

  return (
    <div className={styles.ongoingWrap}>
      <div className={styles.upcoming}>
        <strong>
          {live
            ? t('Зараз тут {n} {who}', {
              n: selectedZone.present_count,
              who: plural(selectedZone.present_count, ['людина', 'людини', 'людей']),
            })
            : t('Зараз тут нікого')}
        </strong>
        {selectedZone.schedule ? t('Грають: {when}', { when: selectedZone.schedule }) : t('Розклад не вказано')}
      </div>

      {selectedZone.description && <p className={styles.heroText}>{selectedZone.description}</p>}

      {participants.length > 0 && (
        <>
          <p className={styles.ongoingParticipantsTitle}>{t('Учасники')}</p>
          <div className={styles.ongoingParticipantsList}>
            {participants.map((p) => {
              const statusInfo = participantStatus(p.status);
              return (
                <div key={p.id} className={styles.ongoingParticipant}>
                  <Avatar person={p} img={styles.ongoingParticipantAvatarImg} fallback={styles.ongoingParticipantAvatar} />
                  <span className={styles.ongoingParticipantName}>{p.username}</span>
                  <span className={`${styles.ongoingParticipantStatus} ${styles[statusInfo.className] || ''}`}>
                    {statusInfo.label}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      <p className={styles.ongoingParticipantsTitle}>{t('Чат зони')}</p>
      {selectedZone.me_present ? (
        <ActivityChat
          key={selectedZone.id}
          activityId={selectedZone.id}
          currentUser={currentUser}
          incoming={incomingMessages}
          syncVersion={syncVersion}
          position={position}
        />
      ) : (
        <p className={styles.emptyState}>{t('Чат відкриється, щойно ти зайдеш у зону.')}</p>
      )}

      <div className={styles.zoneInfoRow}>
        <span className={styles.zoneInfoLabel}>{t('Створив')}</span>
        <span className={styles.zoneInfoValue}>{selectedZone.creator?.username || '—'}</span>
      </div>
      <div className={styles.zoneInfoRow}>
        <span className={styles.zoneInfoLabel}>{t('Радіус')}</span>
        <span className={styles.zoneInfoValue}>{t('{n} м', { n: selectedZone.radius || 80 })}</span>
      </div>
      <div className={styles.zoneInfoRow}>
        <span className={styles.zoneInfoLabel}>{t('Видимість')}</span>
        <span className={styles.zoneInfoValue}>{selectedZone.is_friends_only ? t('Тільки друзі') : t('Для всіх')}</span>
      </div>

      {isZoneCreator ? (
        <button type="button" className={styles.leaveBtn} onClick={onDelete} disabled={deleting}>
          {deleting ? t('Видаляємо…') : t('Видалити зону')}
        </button>
      ) : (
        <button type="button" className={styles.leaveBtn} onClick={onHide}>
          {t('Приховати')}
        </button>
      )}
    </div>
  );
}
