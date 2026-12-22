import { participantStatus } from '../../utils/activity';
import { hasCheckpoints } from '../../lib/activities';
import { walkingMinutes } from '../../lib/time';
import { t } from '../../i18n';
import Avatar from '../Avatar/Avatar';
import styles from '../BottomSheet/BottomSheet.module.css';

function ParticipantRow({ person, isUpcoming, checkpointsTotal }) {
  const status = participantStatus(person.status);
  const eta = person.status === 'accepted' && !isUpcoming ? walkingMinutes(person.distance_to_point_m) : null;
  return (
    <div className={styles.ongoingParticipant}>
      <Avatar person={person} img={styles.ongoingParticipantAvatarImg} fallback={styles.ongoingParticipantAvatar} />
      <span className={styles.ongoingParticipantName}>
        {person.username}
        {person.is_creator && <span className={styles.creatorMark}> · {t('автор')}</span>}
        {person.late_minutes && (
          <span className={styles.lateMark}> · {t('запізниться на {n} хв', { n: person.late_minutes })}</span>
        )}
      </span>
      {eta && <span className={styles.eta}>{t('~{n} хв', { n: eta })}</span>}
      {checkpointsTotal > 0 && (
        <span className={styles.questLeaderKm}>{(person.passed_checkpoints || []).length}/{checkpointsTotal}</span>
      )}
      <span className={`${styles.ongoingParticipantStatus} ${styles[status.className] || ''}`}>{status.label}</span>
    </div>
  );
}

export default function ParticipantsList({ participants, activity, isUpcoming, onInvite }) {
  const checkpointsTotal = hasCheckpoints(activity.category) ? (activity.checkpoints || []).length : 0;
  return (
    <div className={styles.ongoingParticipantsList} role="tabpanel">
      {participants.length === 0 && (
        <div className={styles.emptyState}>
          {activity.is_open
            ? t('Поки нікого. Відкриту активність бачать усі поруч — або поділися запрошенням.')
            : t('Поки нікого — чекаємо відповідей на запрошення.')}
        </div>
      )}
      {participants.map((p) => (
        <ParticipantRow key={p.id} person={p} isUpcoming={isUpcoming} checkpointsTotal={checkpointsTotal} />
      ))}
      {onInvite && (
        <button type="button" className={styles.inviteBtn} onClick={onInvite}>{t('+ Запросити ще')}</button>
      )}
    </div>
  );
}
