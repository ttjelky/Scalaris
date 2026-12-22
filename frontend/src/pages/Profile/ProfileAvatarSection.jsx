import { Link } from 'react-router-dom';
import Avatar from '../../components/Avatar/Avatar';
import { t } from '../../i18n';
import styles from './ProfileAvatarSection.module.css';

export default function ProfileAvatarSection({
  profile,
  isOwnProfile,
  editing,
  onStartEdit,
  avatar,
  onAvatarChange,
}) {
  return (
    <div className={styles.avatarBlock}>
      <div className={styles.avatarWrap}>
        <Avatar person={{ ...profile, avatar }} img={styles.avatarImg} fallback={styles.avatarFallback} />
        {editing && (
          <label className={styles.avatarEditLabel}>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onAvatarChange} hidden />
            {t('Змінити фото')}
          </label>
        )}
      </div>
      <h1 className={styles.username}>{profile.username}</h1>
      {isOwnProfile && !editing && (
        <div className={styles.ownActions}>
          <button className={styles.editButton} onClick={onStartEdit} type="button">
            {t('Редагувати профіль')}
          </button>
          <Link to="/settings" className={styles.editButton}>{t('Налаштування')}</Link>
        </div>
      )}
    </div>
  );
}
