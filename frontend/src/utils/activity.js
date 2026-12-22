import { t } from '../i18n';

export const PARTICIPANT_STATUS = {
  pending: { label: t('очікування'), className: 'statusPending' },
  accepted: { label: t('прийнято'), className: 'statusAccepted' },
  arrived: { label: t('на місці'), className: 'statusArrived' },
  declined: { label: t('відхилено'), className: 'statusDeclined' },
  left: { label: t('вийшов(ла)'), className: 'statusLeft' },
  creator: { label: t('організатор'), className: 'statusArrived' },
  requested: { label: t('хоче приєднатися'), className: 'statusPending' },
  expired: { label: t('не відповів(ла)'), className: 'statusDeclined' },
};

export function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDurationLong(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return t('{h} год {m} хв', { h, m });
  if (m > 0) return t('{m} хв {s} с', { m, s });
  return t('{s} с', { s });
}

export function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return null;
  if (km < 1) return t('{n} м', { n: Math.round(km * 1000) });
  return t('{n} км', { n: km.toFixed(km < 10 ? 1 : 0) });
}

export function formatMeters(m) {
  if (m == null) return null;
  return formatDistance(m / 1000);
}

/** Статус учасника: людський підпис + клас пігулки */
export function participantStatus(status) {
  const info = PARTICIPANT_STATUS[status];
  return info ? { ...info, label: t(info.label) } : { label: status, className: '' };
}
