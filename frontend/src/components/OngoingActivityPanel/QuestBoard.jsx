import { questRanking } from '../../lib/participants';
import { t } from '../../i18n';
import Avatar from '../Avatar/Avatar';
import styles from '../BottomSheet/BottomSheet.module.css';
import TimeLine from './TimeLine';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Квест: хто скільки пройшов */
export default function QuestBoard({ activity, elapsed }) {
  const sorted = questRanking(activity.participants);
  const hasAnyDistance = sorted.some((p) => p.distance_km > 0);
  return (
    <>
      <p className={styles.heroText}>
        <TimeLine activity={activity} elapsed={elapsed} kind={t('Квест')} />{' '}
        {!hasAnyDistance && t('Рухайся — кожен метр рахується.')}
      </p>
      <p className={styles.ongoingParticipantsTitle}>{t('Таблиця лідерів')}</p>
      <div className={styles.questLeaderboard}>
        {sorted.map((p, i) => (
          <div key={p.id} className={`${styles.questLeaderRow} ${i < 3 && hasAnyDistance ? styles[`questPlace${i + 1}`] : ''}`}>
            <span className={styles.questPlace}>{hasAnyDistance ? (MEDALS[i] || `${i + 1}`) : '·'}</span>
            <Avatar person={p} img={styles.questLeaderAvatar} fallback={styles.questLeaderAvatarFallback} />
            <span className={styles.questLeaderName}>
              {p.username}
              {p.suspicious && (
                <span className={styles.suspicious} title={t('Рухався(лась) надто швидко — схоже на транспорт')}> ⚠</span>
              )}
            </span>
            <span className={styles.questLeaderKm}>{t('{n} км', { n: (p.distance_km || 0).toFixed(2) })}</span>
          </div>
        ))}
      </div>
    </>
  );
}
