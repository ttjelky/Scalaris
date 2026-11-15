import { PARTICIPANT_STATUS } from '../../utils/activity';
import styles from '../BottomSheet/BottomSheet.module.css';

import { t } from '../../i18n';
export default function ZonePanel({ selectedZone, isZoneCreator, deleting, onHide, onDelete }) {
  const participants = selectedZone.participants || [];

  return (
    <div className={styles.ongoingWrap}>
      {selectedZone.description && (
        <p className={styles.heroText}>{selectedZone.description}</p>
      )}

      <p className={styles.ongoingParticipantsTitle}>{t('Учасники')}</p>
      <div className={styles.ongoingParticipantsList}>
        {participants.length === 0 ? (
          <div className={styles.emptyState}>{t('Немає учасників')}</div>
        ) : (
          participants.map((p) => {
            const statusInfo = PARTICIPANT_STATUS[p.status] || { label: p.status, className: '' };
            return (
              <div key={p.id} className={styles.ongoingParticipant}>
                {p.avatar ? (
                  <img src={p.avatar} alt="" className={styles.ongoingParticipantAvatarImg} />
                ) : (
                  <span className={styles.ongoingParticipantAvatar}>
                    {p.username?.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className={styles.ongoingParticipantName}>{p.username}</span>
                <span
                  className={`${styles.ongoingParticipantStatus} ${styles[statusInfo.className] || ''}`}
                >
                  {statusInfo.label}
                </span>
              </div>
            );
          })
        )}
      </div>

      {isZoneCreator ? (
        <>
          <div className={styles.zoneInfoRow}>
            <span className={styles.zoneInfoLabel}>{t('Створив')}</span>
            <span className={styles.zoneInfoValue}>
              {selectedZone.creator?.username || '—'}
            </span>
          </div>
          <div className={styles.zoneInfoRow}>
            <span className={styles.zoneInfoLabel}>{t('Радіус')}</span>
            <span className={styles.zoneInfoValue}>{t('{n} м', { n: selectedZone.radius || 80 })}</span>
          </div>
          <div className={styles.zoneInfoRow}>
            <span className={styles.zoneInfoLabel}>{t('Видимість')}</span>
            <span className={styles.zoneInfoValue}>{selectedZone.is_friends_only ? t('Тільки друзі') : t('Для всіх')}</span>
          </div>

          <button
            type="button"
            className={styles.leaveBtn}
            onClick={onDelete}
            disabled={deleting}
          >
            {deleting ? t('Видаляємо…') : t('Видалити зону')}
          </button>
        </>
      ) : (
        <button type="button" className={styles.leaveBtn} onClick={onHide}>
          {t('Приховати')}
        </button>
      )}
    </div>
  );
}
