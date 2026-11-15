import { Link } from 'react-router-dom';
import Navbar from '../NavBar/Navbar';
import { t } from '../../i18n';
import styles from './TopBar.module.css';
import { ACTIVITIES } from './activities';


export default function TopBar({
  user,
  position,
  togglingVisibility,
  hasActivity,
  hideNonParticipants,
  visibleOnMap,
  friendsOnly,
  activeActivityId,
  canCreateActivity,
  onPillClick,
  onHeaderMenuToggle,
  onSidebarMenuToggle,
  onRecenter,
  onToggleVisibility,
  onToggleFriendsOnly,
  onOpenFilters,
  filtersActive = 0,
}) {
  const filtersButton = (side) => (
    <button
      className={`${styles.recenterButton} ${filtersActive ? styles.friendsFilterButtonActive : ''}`}
      onClick={onOpenFilters}
      type="button"
      aria-label={t('Фільтри карти')}
      data-tip={t('Фільтри карти')}
      {...(side ? { 'data-tip-side': side } : {})}
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 7h10M18 7h2M4 17h4M12 17h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="16" cy="7" r="2" stroke="currentColor" strokeWidth="2" />
        <circle cx="10" cy="17" r="2" stroke="currentColor" strokeWidth="2" />
      </svg>
      {filtersActive > 0 && <span className={styles.filterCount}>{filtersActive}</span>}
    </button>
  );

  return (
    <>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Navbar onMenuToggle={onHeaderMenuToggle} />
          <Link to="/profile" className={styles.greetingBlock}>
            {user?.avatar ? (
              <img src={user.avatar} alt="" className={styles.greetingAvatar} />
            ) : (
              <span className={styles.greetingAvatarFallback}>{user?.username?.slice(0, 1).toUpperCase()}</span>
            )}
            <span className={styles.greeting}>{user?.username}</span>
          </Link>
          <button
            className={styles.recenterButton}
            onClick={onRecenter}
            type="button"
            disabled={!position}
            aria-label={t('Показати мою геопозицію')}
            data-tip={t('Де я')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
              <path
                d="M12 2V5M12 19V22M2 12H5M19 12H22"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            className={`${styles.visibilityButton} ${(hasActivity ? hideNonParticipants : !visibleOnMap) ? styles.friendsFilterButtonActive : ''}`}
            onClick={onToggleVisibility}
            type="button"
            disabled={togglingVisibility}
            aria-pressed={hasActivity ? hideNonParticipants : visibleOnMap}
            aria-label={hasActivity
              ? (hideNonParticipants ? t('Показати всіх на карті') : t('Приховати не-учасників'))
              : (visibleOnMap ? t('Сховати мене з карти') : t('Показати мене на карті'))}
            data-tip={hasActivity
              ? (hideNonParticipants ? t('Показати всіх') : t('Тільки учасники'))
              : (visibleOnMap ? t('Видимий на карті') : t('Прихований з карти'))}
          >
            {hasActivity ? (
              hideNonParticipants ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2" />
                  <line x1="1" y1="1" x2="23" y2="23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )
            ) : visibleOnMap ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M1 12C1 12 5 5 12 5C19 5 23 12 23 12C23 12 19 19 12 19C5 19 1 12 1 12Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M17.94 17.94C16.23 19.24 14.24 20 12 20C5 20 1 13 1 13C2.24 10.72 3.9 8.87 5.76 7.53M9.9 4.24C10.58 4.09 11.28 4 12 4C19 4 23 12 23 12C22.39 13.15 21.62 14.29 20.72 15.35M14.12 14.12C13.63 14.65 12.86 15 12 15C10.34 15 9 13.66 9 12C9 11.14 9.35 10.37 9.88 9.88" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M1 1L23 23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            )}
          </button>
          <button
            className={`${styles.friendsFilterButton} ${friendsOnly ? styles.friendsFilterButtonActive : ''}`}
            onClick={onToggleFriendsOnly}
            type="button"
            aria-pressed={friendsOnly}
            aria-label={friendsOnly ? t('Показати всіх на карті') : t('Показати тільки друзів')}
            data-tip={friendsOnly ? t('Тільки друзі') : t('Усі на карті')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {filtersButton()}
        </div>

        <div className={styles.activityPills} role="toolbar" aria-label={t('Створити активність')}>
          {ACTIVITIES.map((activity) => (
            <button
              key={activity.id}
              type="button"
              className={`${styles.activityPill} ${activeActivityId === activity.id ? styles.activityPillActive : ''}`}
              style={{ '--tone': `var(--tone-${activity.id})` }}
              aria-label={t(activity.label)}
              onClick={() => onPillClick(activity)}
              disabled={!canCreateActivity}
              title={canCreateActivity ? undefined : t('Спочатку заверши поточну активність')}
              aria-pressed={activeActivityId === activity.id}
            >
              {activity.icon}
              <span>{t(activity.label)}</span>
            </button>
          ))}
        </div>
      </header>

      <div className={styles.rightSidebar}>
        <Navbar onMenuToggle={onSidebarMenuToggle} />
        <button
          className={styles.recenterButton}
          onClick={onRecenter}
          type="button"
          disabled={!position}
          aria-label={t('Показати мою геопозицію')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
            <path d="M12 2V5M12 19V22M2 12H5M19 12H22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <button
          className={`${styles.visibilityButton} ${!visibleOnMap ? styles.friendsFilterButtonActive : ''}`}
          onClick={onToggleVisibility}
          type="button"
          disabled={togglingVisibility}
          aria-pressed={visibleOnMap}
          aria-label={visibleOnMap ? t('Сховати мене з карти') : t('Показати мене на карті')}
          data-tip={visibleOnMap ? t('Видимий на карті') : t('Прихований з карти')}
          data-tip-side="left"
        >
          {visibleOnMap ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M1 12C1 12 5 5 12 5C19 5 23 12 23 12C23 12 19 19 12 19C5 19 1 12 1 12Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M17.94 17.94C16.23 19.24 14.24 20 12 20C5 20 1 13 1 13C2.24 10.72 3.9 8.87 5.76 7.53M9.9 4.24C10.58 4.09 11.28 4 12 4C19 4 23 12 23 12C22.39 13.15 21.62 14.29 20.72 15.35M14.12 14.12C13.63 14.65 12.86 15 12 15C10.34 15 9 13.66 9 12C9 11.14 9.35 10.37 9.88 9.88" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M1 1L23 23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
        <button
          className={`${styles.friendsFilterButton} ${friendsOnly ? styles.friendsFilterButtonActive : ''}`}
          onClick={onToggleFriendsOnly}
          type="button"
          aria-pressed={friendsOnly}
          aria-label={friendsOnly ? t('Показати всіх на карті') : t('Показати тільки друзів')}
          data-tip={friendsOnly ? t('Тільки друзі') : t('Усі на карті')}
          data-tip-side="left"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {filtersButton('left')}
      </div>
    </>
  );
}
