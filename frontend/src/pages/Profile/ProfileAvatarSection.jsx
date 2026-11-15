import { Link } from 'react-router-dom';
import { t } from '../../i18n';
import styles from './ProfileAvatarSection.module.css';

export default function ProfileAvatarSection({
  profile,
  isOwnProfile,
  editing,
  onStartEdit,
  showAvatarImg,
  displayAvatar,
  onAvatarError,
  onAvatarChange,
}) {
  return (
    <div className={styles.avatarBlock}>
      <div className={styles.avatarWrap}>
        {showAvatarImg ? (
          <img
            src={displayAvatar}
            alt={profile.username}
            className={styles.avatarImg}
            onError={onAvatarError}
          />
        ) : (
          <span className={styles.avatarFallback}>{profile.username?.slice(0, 1).toUpperCase()}</span>
        )}
        {editing && (
          <label className={styles.avatarEditLabel}>
            <input type="file" accept="image/*" onChange={onAvatarChange} hidden />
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
