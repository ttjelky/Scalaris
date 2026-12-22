// Усе, що можна почати. Правила визначає category (її знає сервер), а вид
// збору — kind: кава й футбол відрізняються назвою, малюнком і місцями поруч,
// але працюють однаково. Тексти перекладаються під час рендеру через t().

/** Зустрітися в точці. places — які групи місць пропонувати (lib/places.js) */
export const MEETUPS = [
  { kind: 'coffee', label: 'Кава', places: ['cafe'] },
  { kind: 'food', label: 'Поїсти', places: ['food', 'cafe'] },
  { kind: 'walk', label: 'Прогулянка', places: ['nature'] },
  { kind: 'ball', label: 'М’яч', places: ['sport'] },
  { kind: 'workout', label: 'Тренування', places: ['sport', 'nature'] },
  { kind: 'games', label: 'Настілки', places: ['cafe', 'food'] },
  { kind: 'culture', label: 'Культура', places: ['culture'] },
  { kind: '', label: 'Просто збір', places: [] },
];

/** Рух на час або навипередки */
export const MOVES = [
  { type: 'hunt', label: 'Полювання', hint: 'Обійти місця першим' },
  { type: 'cross', label: 'Крос', hint: 'Маршрут по черзі' },
  { type: 'quest', label: 'Квест', hint: 'Хто пройде більше' },
];

export const CATEGORY_LABEL = {
  gathering: 'Збір', cross: 'Крос', quest: 'Квест', hunt: 'Полювання', zone: 'Ігрова зона',
};
const KIND_LABEL = Object.fromEntries(MEETUPS.filter((m) => m.kind).map((m) => [m.kind, m.label]));

/** Назва активності без t(): «Кава», «Крос» */
export function activityLabel({ category, kind } = {}) {
  return KIND_LABEL[kind] || CATEGORY_LABEL[category] || 'Активність';
}

/** Який малюнок показати */
export function activityGlyph({ category, kind } = {}) {
  return KIND_LABEL[kind] ? kind : category;
}

/** Активності з чекпоінтами: крос — по черзі, полювання — у будь-якому порядку */
export function hasCheckpoints(category) {
  return category === 'cross' || category === 'hunt';
}

export function placesForKind(kind) {
  return MEETUPS.find((m) => m.kind === kind)?.places || [];
}
