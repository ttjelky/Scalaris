import { decideRequest } from '../../api/activities';
import { t } from '../../i18n';
import styles from '../BottomSheet/BottomSheet.module.css';

/** Заявки на приєднання — бачить лише автор */
export default function JoinRequests({ activity, setActivity, busy, run }) {
  const requests = activity.join_requests || [];
  if (requests.length === 0) return null;

  const decide = (userId, decision) => run(async () => {
    const { data } = await decideRequest(activity.id, userId, decision);
    setActivity(data);
  });

  return (
    <div className={styles.requests}>
      <p className={styles.ongoingParticipantsTitle}>{t('Хочуть приєднатися')}</p>
      {requests.map((r) => (
        <div key={r.id} className={styles.requestRow}>
          <span>{r.username}</span>
          <button type="button" className={styles.approveBtn} onClick={() => decide(r.id, 'approve')} disabled={busy}>
            {t('Прийняти')}
          </button>
          <button type="button" className={styles.declineBtn} onClick={() => decide(r.id, 'decline')} disabled={busy}>
            {t('Відхилити')}
          </button>
        </div>
      ))}
    </div>
  );
}
