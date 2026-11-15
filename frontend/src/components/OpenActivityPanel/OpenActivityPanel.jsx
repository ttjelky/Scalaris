import { useState } from 'react';
import { joinActivity } from '../../api/activities';
import WeatherChip from '../WeatherChip/WeatherChip';
import { formatDurationLong, formatMeters } from '../../utils/activity';
import { parseApiError } from '../../utils/apiErrors';
import { formatStart, walkingMinutes } from '../../lib/time';
import { t } from '../../i18n';
import styles from '../BottomSheet/BottomSheet.module.css';

const CATEGORY = { gathering: 'Збір', cross: 'Крос', quest: 'Квест' };

/** Відкрита активність, обрана на карті: що, де, коли, скільки місць — і приєднатися. */
export default function OpenActivityPanel({ activity, canJoin, onJoined, onRequested }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const status = activity.my_status;
  const upcoming = activity.live_status === 'pending' && activity.scheduled_at;
  const full = activity.spots_left <= 0;

  const join = async () => {
    setPending(true);
    setError('');
    try {
      const res = await joinActivity(activity.id);
      if (res.status === 202) onRequested(activity);
      else onJoined(res.data);
    } catch (err) {
      setError(parseApiError(err, { fallback: t('Не вдалося приєднатися.') }).generalError);
    } finally {
      setPending(false);
    }
  };

  let action;
  if (status === 'creator') action = <p className={styles.panelNote}>{t('Це твоя активність.')}</p>;
  else if (status === 'accepted' || status === 'arrived') action = <p className={styles.panelNote}>{t('Ти вже йдеш.')}</p>;
  else if (status === 'requested') action = <p className={styles.panelNote}>{t('Заявку надіслано — чекаємо автора.')}</p>;
  else if (full) action = <p className={styles.panelNote}>{t('Усі місця зайняті.')}</p>;
  else if (!canJoin) action = <p className={styles.panelNote}>{t('Спочатку заверши поточну активність')}</p>;
  else {
    action = (
      <button type="button" className={styles.joinBtn} onClick={join} disabled={pending}>
        {pending ? t('Зачекай…') : activity.requires_approval ? t('Надіслати заявку') : t('Приєднатися')}
      </button>
    );
  }

  return (
    <div className={styles.ongoingWrap}>
      {activity.description && <p className={styles.heroText}>{activity.description}</p>}

      <div className={styles.factList}>
        <div className={styles.zoneInfoRow}>
          <span className={styles.zoneInfoLabel}>{t('Що')}</span>
          <span className={styles.zoneInfoValue}>{t(CATEGORY[activity.category] || 'Активність')}</span>
        </div>
        <div className={styles.zoneInfoRow}>
          <span className={styles.zoneInfoLabel}>{t('Коли')}</span>
          <span className={styles.zoneInfoValue}>
            {upcoming ? formatStart(activity.scheduled_at) : t('вже йде')}
            {activity.duration_seconds ? ` · ${formatDurationLong(activity.duration_seconds * 1000)}` : ''}
          </span>
        </div>
        {activity.place_name && (
          <div className={styles.zoneInfoRow}>
            <span className={styles.zoneInfoLabel}>{t('Де')}</span>
            <span className={styles.zoneInfoValue}>{activity.place_name}</span>
          </div>
        )}
        {activity.distance_m != null && (
          <div className={styles.zoneInfoRow}>
            <span className={styles.zoneInfoLabel}>{t('Від тебе')}</span>
            <span className={styles.zoneInfoValue}>
              {formatMeters(activity.distance_m)} · {t('~{n} хв пішки', { n: walkingMinutes(activity.distance_m) })}
            </span>
          </div>
        )}
        <div className={styles.zoneInfoRow}>
          <span className={styles.zoneInfoLabel}>{t('Організатор')}</span>
          <span className={styles.zoneInfoValue}>{activity.creator?.username}</span>
        </div>
        <div className={styles.zoneInfoRow}>
          <span className={styles.zoneInfoLabel}>{t('Місця')}</span>
          <span className={styles.zoneInfoValue}>
            {t('{taken} з {max}', { taken: activity.participants_count, max: activity.max_participants })}
            {activity.requires_approval ? ` · ${t('за схваленням')}` : ''}
          </span>
        </div>
      </div>

      <div className={styles.weatherRow}>
        <WeatherChip lat={activity.latitude} lng={activity.longitude} at={upcoming ? activity.scheduled_at : null} />
      </div>

      {error && <p className={styles.panelError} role="alert">{error}</p>}
      <div className={styles.panelActions}>{action}</div>
    </div>
  );
}
