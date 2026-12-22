import { useState } from 'react';
import { LogoutIcon } from '../../components/icons';
import LogoutDialog from '../../components/LogoutDialog/LogoutDialog';
import { t } from '../../i18n';
import styles from './LogoutSection.module.css';

export default function LogoutSection() {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <button className={styles.logoutButton} onClick={() => setConfirming(true)} type="button">
        <span className={styles.logoutIcon} aria-hidden="true"><LogoutIcon size={18} /></span>
        {t('Вийти з акаунту')}
      </button>
      {confirming && <LogoutDialog onClose={() => setConfirming(false)} />}
    </>
  );
}
