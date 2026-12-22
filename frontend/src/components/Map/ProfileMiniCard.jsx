import { t } from '../../i18n';
import Avatar from '../Avatar/Avatar';
import styles from './ProfileMiniCard.module.css';

export default function ProfileMiniCard({ person, onClose, onViewProfile }) {
  return (
    <div className={styles.profileCardBackdrop} onClick={onClose}>
      <div className={styles.profileCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.profileCardAvatarWrap}>
          <Avatar person={person} img={styles.profileCardAvatarImg} fallback={styles.profileCardAvatarFallback} />
        </div>
        <div className={styles.profileCardName}>{person.username}</div>
        <button
          type="button"
          className={styles.profileCardButton}
          onClick={() => {
            onViewProfile?.(person);
            onClose();
          }}
        >
          {t('Перейти в профіль')}
        </button>
      </div>
    </div>
  );
}
