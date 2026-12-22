import { hasCheckpoints } from './activities';
import { metersBetween } from './geo';

/** автор збору не має запрошення — показуємо його першим, щоб було видно, хто веде */
export function withCreator({ creator, participants = [] }) {
  if (!creator || participants.some((p) => p.id === creator.id)) return participants;
  return [{ ...creator, status: 'creator', is_creator: true }, ...participants];
}

/** Квест: більше кілометрів — вище; хто їхав транспортом — унизу */
export function questRanking(participants = []) {
  return [...participants].sort(
    (a, b) => (Boolean(a.suspicious) - Boolean(b.suspicious)) || ((b.distance_km || 0) - (a.distance_km || 0)),
  );
}

/** Окремий екран є в активностей, під час яких рухаються на час */
export function hasLiveScreen(activity) {
  return activity?.live_status === 'active' && ['cross', 'quest', 'hunt'].includes(activity.category);
}

/** Чекпоінти, які лишились: у кросі — за порядком, у полюванні — від найближчого */
export function remainingCheckpoints(activity, passedIds, position) {
  if (!hasCheckpoints(activity?.category)) return [];
  const left = (activity.checkpoints || []).filter((cp) => !(passedIds || []).includes(cp.id));
  if (activity.category !== 'hunt' || !position) return left;
  const meters = (cp) => metersBetween(position, [cp.latitude, cp.longitude]);
  return left.sort((a, b) => meters(a) - meters(b));
}

export function nextCheckpoint(activity, passedIds, position) {
  return remainingCheckpoints(activity, passedIds, position)[0] || null;
}
