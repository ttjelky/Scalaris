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
  return activity?.live_status === 'active' && ['cross', 'quest'].includes(activity.category);
}
