import { createPortal } from 'react-dom';
import { hasCheckpoints } from '../../lib/activities';
import useDialog from '../../hooks/useDialog';
import useWakeLock from '../../hooks/useWakeLock';
import { formatClock } from '../../utils/activity';
import { t } from '../../i18n';
import ActivityGlyph from '../ActivityGlyph/ActivityGlyph';
import { MoreIcon } from '../icons';
import CrossLive from './CrossLive';
import QuestLive from './QuestLive';
import styles from './LiveScreen.module.css';

/**
 * Екран під час кросу, квесту чи полювання: на бігу видно лише головне — куди, скільки
 * лишилось і час. Чат, учасники й решта дій — у шторці за кнопкою «Ще».
 */
export default function LiveScreen({ activity, elapsed, me, position, onMap, onMore }) {
  const ref = useDialog(onMap);
  useWakeLock(true);

  const limit = activity.duration_seconds ? activity.duration_seconds * 1000 : null;
  const clock = formatClock(limit ? Math.max(0, limit - elapsed) : elapsed);
  const Body = hasCheckpoints(activity.category) ? CrossLive : QuestLive;

  return createPortal(
    <div
      ref={ref}
      className={styles.screen}
      role="dialog"
      aria-modal="true"
      aria-label={activity.title}
      style={{ '--tone': `var(--pin-${activity.category})` }}
    >
      <header className={styles.top}>
        <span className={styles.glyph}><ActivityGlyph id={activity.category} size={22} /></span>
        <h2 className={styles.title}>{activity.title}</h2>
        <button type="button" className={styles.more} onClick={onMore} aria-label={t('Учасники, чат та інше')}>
          <MoreIcon size={24} />
        </button>
      </header>

      <Body activity={activity} me={me} position={position} />

      <footer className={styles.bottom}>
        <div className={styles.clock}>
          <span className={styles.clockValue}>{clock}</span>
          <span className={styles.clockLabel}>{limit ? t('залишилось') : t('триває')}</span>
        </div>
        <button type="button" className={styles.map} onClick={onMap}>{t('Карта')}</button>
      </footer>
    </div>,
    document.body,
  );
}
