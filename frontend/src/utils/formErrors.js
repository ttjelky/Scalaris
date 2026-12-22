import { t } from '../i18n';
import { parseApiError, translateMessage } from './apiErrors';

// Помилки створення активності від сервера → під потрібні поля форми.
// Раніше форма показувала їх сирими: «participant_ids: …», «checkpoints_data: …».
const FIELD_MAP = {
  participant_ids: 'participants',
  checkpoints_data: 'checkpoints',
  duration_seconds: 'duration',
  latitude: 'location',
  longitude: 'location',
  title: 'title',
  description: 'description',
  geofence_radius_m: 'radius',
  scheduled_at: 'when',
};

function flatten(value) {
  if (Array.isArray(value)) return value.map(flatten).join(' ');
  if (value && typeof value === 'object') return Object.values(value).map(flatten).join(' ');
  return String(value ?? '');
}

/** → { fields: { participants?, checkpoints?, … }, general: string | null } */
export function mapActivityErrors(err) {
  const data = err?.response?.data;
  if (!err?.response) {
    return { fields: {}, general: t('Не вдалося з’єднатися з сервером. Перевір інтернет і спробуй ще раз.') };
  }
  const { status } = err.response;
  if (status === 429 || status >= 500) {
    return { fields: {}, general: parseApiError(err).generalError };
  }
  if (!data || typeof data !== 'object') {
    return { fields: {}, general: t('Неочікувана помилка. Спробуйте пізніше.') };
  }

  const fields = {};
  const general = [];
  Object.entries(data).forEach(([key, value]) => {
    const text = flatten(value);
    const message = translateMessage(text) || text;
    const field = FIELD_MAP[key];
    if (field) fields[field] = fields[field] ? `${fields[field]} ${message}` : message;
    else general.push(message);
  });
  return { fields, general: general.length ? general.join(' ') : null };
}
