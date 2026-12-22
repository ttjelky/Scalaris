import { formatClock } from '../utils/activity';
import { t } from '../i18n';
import { hasCheckpoints } from './activities';

/** Число учасника в таблиці результатів */
export function metric(category, row) {
  if (category === 'quest') return t('{n} км', { n: row.distance_km.toFixed(2) });
  if (hasCheckpoints(category)) {
    if (row.finish_seconds != null) return formatClock(row.finish_seconds * 1000);
    return category === 'hunt'
      ? t('місць: {n}', { n: row.checkpoints_passed })
      : t('{n} чекп.', { n: row.checkpoints_passed });
  }
  if (row.arrived_seconds != null) return t('на місці за {time}', { time: formatClock(row.arrived_seconds * 1000) });
  return row.status === 'left' ? t('вийшов(ла)') : t('не дійшов(ла)');
}

/** Мій головний результат: число, яке «накручується», як його писати, і підпис */
export function headline(data, me) {
  if (data.category === 'quest') {
    return { value: me.distance_km, format: (v) => t('{n} км', { n: v.toFixed(2) }), caption: t('пройдено у квесті') };
  }
  if (hasCheckpoints(data.category)) {
    const isHunt = data.category === 'hunt';
    if (me.finish_seconds != null) {
      return { value: me.finish_seconds, format: (v) => formatClock(v * 1000), caption: isHunt ? t('і всі місця знайдено') : t('час на маршруті') };
    }
    const total = data.checkpoints.length;
    return { value: me.checkpoints_passed, format: (v) => `${Math.round(v)}/${total}`, caption: isHunt ? t('місць знайдено') : t('чекпоінтів пройдено') };
  }
  if (me.arrived_seconds != null) {
    return { value: me.arrived_seconds, format: (v) => formatClock(v * 1000), caption: t('і ти на місці') };
  }
  return null;
}
