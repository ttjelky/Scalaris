import { locale, t } from '../i18n';
import { formatDurationLong } from '../utils/activity';

/** «о 18:30» сьогодні, «завтра о 9:00», «пт, 14 лист. о 19:00» */
export function formatStart(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((day - today) / 86400000);
  if (diffDays === 0) return t('сьогодні о {time}', { time });
  if (diffDays === 1) return t('завтра о {time}', { time });
  const date = d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  return t('{date} о {time}', { date, time });
}

/** «через 1 год 20 хв» або «вже почалось» */
export function untilStart(iso) {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return t('вже почалось');
  return t('через {time}', { time: formatDurationLong(ms).replace(/ \d+ (с|s)$/, '') });
}

/** Скільки йти пішки (≈4.8 км/год) */
export function walkingMinutes(meters) {
  if (meters == null) return null;
  return Math.max(1, Math.round(meters / 80));
}
