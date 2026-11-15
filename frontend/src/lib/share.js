import { t } from '../i18n';

/** Системне меню «Поділитися»; без нього — копіюємо в буфер. Повертає 'shared' | 'copied' | 'failed'. */
export async function shareLink(url, title) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text: title, url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    window.prompt(t('Скопіюй посилання'), url);
    return 'copied';
  }
}

export function joinUrl(code) {
  return `${window.location.origin}/join/${code}`;
}
