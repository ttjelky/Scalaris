import useNextCheckpoint from '../../hooks/useNextCheckpoint';
import { formatMeters } from '../../utils/activity';
import { t } from '../../i18n';
import styles from '../BottomSheet/BottomSheet.module.css';
import TimeLine from './TimeLine';

/** Крос чи полювання у шторці: час і пройдений маршрут. Стрілка й великі цифри — на LiveScreen. */
export default function CrossProgress({ activity, elapsed, me, position }) {
  const next = useNextCheckpoint(activity, me, position);

  const isHunt = activity.category === 'hunt';
  const checkpoints = activity.checkpoints || [];
  const isPassed = (cp) => (me?.passed_checkpoints || []).includes(cp.id);

  return (
    <>
      <p className={styles.heroText}>
        <TimeLine activity={activity} elapsed={elapsed} kind={isHunt ? t('Полювання') : t('Крос')} />{' '}
        {next.meters != null && (next.checkpoint.name
          ? t('До «{name}» — {d}', { name: next.checkpoint.name, d: formatMeters(next.meters) })
          : t('До чекпоінту {n} — {d}', { n: next.checkpoint.order, d: formatMeters(next.meters) }))}
      </p>
      {me?.finished_at && <p className={styles.panelNote}>{isHunt ? t('Усі місця знайдено 🎉') : t('Фініш! Ти пройшов(ла) всі чекпоінти 🎉')}</p>}
      <p className={styles.ongoingParticipantsTitle}>{isHunt ? t('Знайдено {n} з {total}', { n: checkpoints.filter(isPassed).length, total: checkpoints.length }) : t('Мій маршрут')}</p>
      <div className={styles.checkpointProgress} aria-label={t('Пройдені чекпоінти')}>
        {checkpoints.map((cp) => {
          const passed = isPassed(cp);
          return (
            <div
              key={cp.id}
              className={`${styles.checkpointStep} ${passed ? styles.checkpointStepPassed : ''}`}
              title={cp.name || undefined}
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
