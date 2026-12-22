import { formatClock } from '../utils/activity';
import { t } from '../i18n';

/** Число учасника в таблиці результатів */
export function metric(category, row) {
  if (category === 'quest') return t('{n} км', { n: row.distance_km.toFixed(2) });
  if (category === 'cross') {
    if (row.finish_seconds != null) return formatClock(row.finish_seconds * 1000);
    return t('{n} чекп.', { n: row.checkpoints_passed });
  }
  if (row.arrived_seconds != null) return t('на місці за {time}', { time: formatClock(row.arrived_seconds * 1000) });
  return row.status === 'left' ? t('вийшов(ла)') : t('не дійшов(ла)');
}

/** Мій головний результат: число, яке «накручується», як його писати, і підпис */
export function headline(data, me) {
  if (data.category === 'quest') {
    return { value: me.distance_km, format: (v) => t('{n} км', { n: v.toFixed(2) }), caption: t('пройдено у квесті') };
  }
  if (data.category === 'cross') {
    if (me.finish_seconds != null) {
      return { value: me.finish_seconds, format: (v) => formatClock(v * 1000), caption: t('час на маршруті') };
    }
    const total = data.checkpoints.length;
    return { value: me.checkpoints_passed, format: (v) => `${Math.round(v)}/${total}`, caption: t('чекпоінтів пройдено') };
  }
  if (me.arrived_seconds != null) {
    return { value: me.arrived_seconds, format: (v) => formatClock(v * 1000), caption: t('і ти на місці') };
  }
  return null;
}
