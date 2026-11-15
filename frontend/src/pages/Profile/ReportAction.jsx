import { useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/axios';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import styles from './ReportAction.module.css';

const REASONS = [
  { value: 'spam', label: 'Спам' },
  { value: 'harassment', label: 'Переслідування або образи' },
  { value: 'fake', label: 'Фейковий акаунт' },
  { value: 'inappropriate', label: 'Неприйнятний контент' },
  { value: 'other', label: 'Інше' },
];

/** «Поскаржитися» на чужому профілі: причина + деталі → /users/<id>/report/ */
export default function ReportAction({ userId, username }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!reason) {
      setError(t('Обери причину.'));
      return;
    }
    setPending(true);
    setError('');
    try {
      await api.post(`/users/${userId}/report/`, { reason, details });
      setSent(true);
      setOpen(false);
    } catch (err) {
      setError(parseApiError(err, { fallback: t('Не вдалося надіслати скаргу.') }).generalError);
    } finally {
      setPending(false);
    }
  };

  if (sent) {
    return <p className={styles.sent} role="status">{t('Дякуємо, скаргу надіслано. Ми її розглянемо.')}</p>;
  }

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => setOpen(true)}>
        {t('Поскаржитися')}
      </button>
      {open && createPortal(
        <ConfirmDialog
          title={t('Скарга на {name}', { name: username })}
          text={t('{name} не дізнається, хто поскаржився.', { name: username })}
          confirmLabel={t('Надіслати')}
          loadingLabel={t('Надсилаємо…')}
          loading={pending}
          tone="primary"
          onConfirm={submit}
          onCancel={() => { setOpen(false); setError(''); }}
        >
          <div className={styles.reasons} role="radiogroup" aria-label={t('Причина')}>
            {REASONS.map((r) => (
              <button
                key={r.value}
                type="button"
                role="radio"
                aria-checked={reason === r.value}
                className={`${styles.reason} ${reason === r.value ? styles.reasonActive : ''}`}
                onClick={() => setReason(r.value)}
              >
                {t(r.label)}
              </button>
            ))}
          </div>
          <textarea
            className={styles.details}
            value={details}
            maxLength={500}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t('Що сталося? (необов’язково)')}
            aria-label={t('Деталі')}
          />
          {error && <p className={styles.error} role="alert">{error}</p>}
        </ConfirmDialog>,
        document.body,
      )}
    </>
  );
}
