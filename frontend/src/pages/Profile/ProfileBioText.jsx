import styles from './ProfileBioText.module.css';

import { t } from '../../i18n';
export default function ProfileBioText({ bio, isOwnProfile }) {
  return (
    <p className={styles.bio}>
      {bio || (isOwnProfile ? t('Додай опис про себе.') : t('Користувач ще не додав опис.'))}
    </p>
  );
}
