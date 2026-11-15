import { useMemo } from 'react';
import { t } from '../../../i18n';

/**
 * Хто з людей поруч видно на карті й у списку: фільтри карти (люди / лише друзі)
 * і «лише учасники» під час активності. Дружбу бере з самих даних nearby
 * (friendship_status) — окремий запит списку друзів не потрібен.
 */
export default function useFriendsFilter({ nearbyUsers, ongoingActivity, hideNonParticipants, filters }) {
  const friendsOnly = Boolean(filters?.friendsOnly);
  const showPeople = filters?.people ?? true;

  const activityParticipantIds = useMemo(() => {
    if (!ongoingActivity) return null;
    const ids = (ongoingActivity.participants || [])
      .filter((p) => p.status === 'accepted' || p.status === 'arrived')
      .map((p) => p.id);
    if (ongoingActivity.creator?.id) ids.push(ongoingActivity.creator.id);
    return new Set(ids);
  }, [ongoingActivity]);

  const nearbyUsersFiltered = useMemo(() => {
    if (!showPeople) return [];
    let list = nearbyUsers;
    if (friendsOnly) list = list.filter((u) => u.friendship_status === 'friends');
    if (hideNonParticipants && activityParticipantIds) list = list.filter((u) => activityParticipantIds.has(u.id));
    return list;
  }, [nearbyUsers, showPeople, friendsOnly, hideNonParticipants, activityParticipantIds]);

  const filterLabel = !showPeople
    ? t('Людей приховано')
    : hideNonParticipants && friendsOnly
      ? t('Друзі · Учасники')
      : hideNonParticipants
        ? t('Учасники')
        : friendsOnly
          ? t('Лише друзі')
          : null;

  return {
    friendsOnly,
    nearbyUsersFiltered,
    nearbyCount: nearbyUsersFiltered.length,
    filterLabel,
  };
}
