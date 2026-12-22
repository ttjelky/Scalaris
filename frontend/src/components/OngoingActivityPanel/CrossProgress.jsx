import useNextCheckpoint from '../../hooks/useNextCheckpoint';
import { formatMeters } from '../../utils/activity';
import { t } from '../../i18n';
import styles from '../BottomSheet/BottomSheet.module.css';
import TimeLine from './TimeLine';

/** Крос у шторці: час і пройдений маршрут. Стрілка й великі цифри — на LiveScreen. */
export default function CrossProgress({ activity, elapsed, me, position }) {
  const next = useNextCheckpoint(activity, me, position);

  return (
    <>
      <p className={styles.heroText}>
        <TimeLine activity={activity} elapsed={elapsed} kind={t('Крос')} />{' '}
        {next.meters != null && t('До чекпоінту {n} — {d}', { n: next.checkpoint.order, d: formatMeters(next.meters) })}
      </p>
      {me?.finished_at && <p className={styles.panelNote}>{t('Фініш! Ти пройшов(ла) всі чекпоінти 🎉')}</p>}
      <p className={styles.ongoingParticipantsTitle}>{t('Мій маршрут')}</p>
      <div className={styles.checkpointProgress} aria-label={t('Пройдені чекпоінти')}>
        {(activity.checkpoints || []).map((cp) => {
          const passed = (me?.passed_checkpoints || []).includes(cp.id);
          return (
            <div
              key={cp.id}
              className={`${styles.checkpointStep} ${passed ? styles.checkpointStepPassed : ''}`}
              aria-label={passed ? t('Чекпоінт {n} пройдено', { n: cp.order }) : t('Чекпоінт {n}', { n: cp.order })}
            >
              <span className={styles.checkpointStepNumber}>{cp.order}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
