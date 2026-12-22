import { Link } from 'react-router-dom';
import { formatMeters } from '../../utils/activity';
import { NEARBY_RADIUS_KM } from '../../pages/Home/hooks/useGeoTracking';
import { t } from '../../i18n';
import Avatar from '../Avatar/Avatar';
import styles from '../BottomSheet/BottomSheet.module.css';

export default function NearbyUsersList({ nearbyUsersFiltered, friendsOnly, sheetState, onCreateOpen, onInviteFriends }) {
  return (
    <>
      <p className={styles.ongoingParticipantsTitle}>{t('Люди в радіусі {n} км', { n: NEARBY_RADIUS_KM })}</p>

      <div className={styles.userList} key={sheetState}>
        {nearbyUsersFiltered.length === 0 ? (
          <div className={styles.emptyState}>
            {friendsOnly
              ? t('Немає друзів поруч. Спробуй вимкнути фільтр.')
              : t('Поки що нікого поруч немає. Почни сам(а) — інші підтягнуться.')}
            {!friendsOnly && (onCreateOpen || onInviteFriends) && (
              <div className={styles.coldStart}>
                {onCreateOpen && (
                  <button type="button" className={styles.joinBtn} onClick={onCreateOpen}>
                    {t('Створити відкриту активність')}
                  </button>
                )}
                {onInviteFriends && (
                  <button type="button" className={styles.inviteBtn} onClick={onInviteFriends}>
                    {t('Покликати друзів у Scalaris')}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          nearbyUsersFiltered.map((person) => (
            <Link className={styles.userCard} key={person.id} to={`/profile/${person.id}`}>
              <Avatar person={person} img={styles.userAvatarImg} fallback={styles.userAvatar} />
              <div className={styles.userMeta}>
                <div className={styles.userName}>{person.username}</div>
                <div className={`${styles.userStatus} ${person.is_online ? styles.userStatusOnline : ''}`}>
                  {person.is_online ? t('онлайн') : t('був(ла) нещодавно')}
                  {person.friendship_status === 'friends' && <span> · {t('друг')}</span>}
                </div>
              </div>
              {person.distance_m != null && (
                <span className={styles.userDistance}>
                  {person.is_approximate ? '≈ ' : ''}{formatMeters(person.distance_m)}
                </span>
              )}
            </Link>
          ))
        )}
      </div>
    </>
  );
}
