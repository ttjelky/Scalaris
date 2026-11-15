import ReportAction from './ReportAction';
import { t } from '../../i18n';
import styles from './BlockAction.module.css';

export default function BlockAction({ blocked, togglingBlock, onClick, userId, username }) {
  return (
    <div className={styles.safetyActions}>
      <button
        className={styles.blockButton}
        onClick={onClick}
        type="button"
        disabled={togglingBlock}
      >
        {blocked ? t('Розблокувати') : t('Заблокувати')}
      </button>
      {!blocked && userId && <ReportAction userId={userId} username={username} />}
    </div>
  );
}
