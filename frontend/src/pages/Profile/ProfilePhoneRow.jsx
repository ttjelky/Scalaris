import { PhoneIcon } from '../../components/icons';
import styles from './ProfilePhoneRow.module.css';

import { t } from '../../i18n';
export default function ProfilePhoneRow({ phone, isOwnProfile, onAddClick }) {
  return (
    <div className={styles.phoneRow}>
      {phone ? (
        <>
          <span className={styles.phoneIcon} aria-hidden="true">
            <PhoneIcon />
          </span>
          <span className={styles.phoneValue}>{phone}</span>
        </>
      ) : (
        isOwnProfile && (
          <button className={styles.phoneAddButton} onClick={onAddClick} type="button">
            <PhoneIcon />
            {t('Додати номер телефону')}
          </button>
        )
      )}
    </div>
  );
}
