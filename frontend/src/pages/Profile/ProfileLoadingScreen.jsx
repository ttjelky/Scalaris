import styles from './ProfileLoadingScreen.module.css';

import { t } from '../../i18n';
export default function ProfileLoadingScreen() {
  return (
    <div className={styles.screen}>
      <div className={styles.overlayState}>
        <div className="lane" aria-hidden="true">
          <span className="lane__dot" />
        </div>
        <p>{t('Завантажуємо профіль…')}</p>
      </div>
    </div>
  );
}
