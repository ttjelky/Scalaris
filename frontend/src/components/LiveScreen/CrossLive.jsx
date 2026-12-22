import { useState } from 'react';
import useHeading, { requestCompassPermission } from '../../hooks/useHeading';
import useNextCheckpoint from '../../hooks/useNextCheckpoint';
import { metersBetween } from '../../lib/geo';
import { remainingCheckpoints } from '../../lib/participants';
import { formatMeters } from '../../utils/activity';
import { t } from '../../i18n';
import { CheckIcon } from '../icons';
import styles from './LiveScreen.module.css';

/** iPhone просить дозвіл на компас лише з дотику; решта вмикає його сама */
const needsPermission = () => typeof window.DeviceOrientationEvent?.requestPermission === 'function';

const VISIBLE = 3;

/**
 * Крос: стрілка до наступного чекпоінту й пройдена частина маршруту.
 * Полювання: стрілка до найближчого з іще не знайдених місць і решта — списком.
 */
export default function CrossLive({ activity, me, position }) {
  const [compassOn, setCompassOn] = useState(() => !needsPermission());
  const heading = useHeading(compassOn);
  const next = useNextCheckpoint(activity, me, position);

  const isHunt = activity.category === 'hunt';
  const rest = isHunt ? remainingCheckpoints(activity, me?.passed_checkpoints, position).slice(1, 1 + VISIBLE) : [];

  const total = activity.checkpoints?.length || 0;
  const passed = me?.passed_checkpoints?.length || 0;
  const finished = Boolean(me?.finished_at) || (total > 0 && passed >= total);

  return (
    <div className={styles.body}>
      <div className={styles.track} role="img" aria-label={t('Пройдено {n} з {total}', { n: passed, total })}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < passed ? styles.trackOn : i === passed ? styles.trackNow : styles.trackOff} />
        ))}
      </div>

      {finished ? (
        <div className={styles.center}>
          <span className={styles.done}><CheckIcon size={96} /></span>
          <p className={styles.big}>{isHunt ? t('Усе знайдено!') : t('Фініш!')}</p>
          <p className={styles.sub}>{t('Чекаємо на інших учасників')}</p>
        </div>
      ) : (
        <div className={styles.center} key={next.checkpoint?.id}>
          <div className={styles.dial}>
            <svg
              className={styles.needle}
              viewBox="0 0 100 100"
              aria-hidden="true"
              style={{ transform: `rotate(${(next.bearing ?? 0) - (heading ?? 0)}deg)` }}
            >
              <path d="M50 10 78 82 50 67 22 82z" />
            </svg>
          </div>
          <p className={styles.big}>{next.meters == null ? '—' : formatMeters(next.meters)}</p>
          <p className={styles.sub}>
            {next.checkpoint?.name || (isHunt
              ? t('знайдено {n} з {total}', { n: passed, total })
              : t('до чекпоінту {n} з {total}', { n: next.checkpoint?.order ?? 1, total }))}
          </p>
          {!compassOn ? (
            <button
              type="button"
              className={styles.compass}
              onClick={async () => setCompassOn(await requestCompassPermission())}
            >
              {t('Увімкнути компас')}
            </button>
          ) : heading == null && <p className={styles.hint}>{t('Компаса немає: стрілка показує, якщо північ угорі')}</p>}
        </div>
      )}

      {rest.length > 0 && (
        <ul className={styles.board} aria-label={t('Ще шукаємо')}>
          {rest.map((cp) => (
            <li key={cp.id} className={styles.boardRow}>
              <span className={styles.boardName}>{cp.name || t('Точка {n}', { n: cp.order })}</span>
              {position && (
                <span className={styles.boardKm}>{formatMeters(metersBetween(position, [cp.latitude, cp.longitude]))}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
