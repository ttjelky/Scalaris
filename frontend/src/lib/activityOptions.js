// Спільні параметри створення активності (назва, коли, де, відкритість) —
// стан форми й перетворення на поля API.

export const DEFAULT_OPTIONS = {
  title: '',
  when: 'now', // 'now' | '30' | '60' | 'custom'
  custom: '', // значення <input type="datetime-local">
  placeName: '',
  isOpen: false,
  maxParticipants: 8,
  requiresApproval: false,
};

/** Коли стартує: Date або null (зараз) */
export function startDate(opts) {
  if (opts.when === '30') return new Date(Date.now() + 30 * 60000);
  if (opts.when === '60') return new Date(Date.now() + 60 * 60000);
  if (opts.when === 'custom' && opts.custom) return new Date(opts.custom);
  return null;
}

export function optionsToBody(opts, fallbackTitle) {
  const start = startDate(opts);
  return {
    title: opts.title.trim() || fallbackTitle,
    place_name: opts.placeName.trim(),
    scheduled_at: start ? start.toISOString() : null,
    is_open: opts.isOpen,
    max_participants: opts.maxParticipants,
    requires_approval: opts.isOpen && opts.requiresApproval,
  };
}

/** Перевірка на клієнті; повертає { field: повідомлення } */
export function validateOptions(opts, t) {
  const errs = {};
  if (opts.when === 'custom') {
    const start = startDate(opts);
    if (!start || Number.isNaN(start.getTime())) errs.when = t('Обери дату й час.');
    else if (start < new Date(Date.now() - 5 * 60000)) errs.when = t('Цей час уже минув.');
    else if (start > new Date(Date.now() + 14 * 86400000)) errs.when = t('Плануй не далі ніж на два тижні вперед.');
  }
  return errs;
}
