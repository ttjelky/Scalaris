import { useState } from 'react';
import api from '../../api/axios';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import styles from './BlockAction.module.css';
import ReportAction from './ReportAction';

export default function BlockAction({ userId, username, blocked, onChange }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const toggle = async () => {
    setPending(true);
    setError('');
    try {
      if (blocked) await api.delete(`/users/${userId}/block/`);
      else await api.post(`/users/${userId}/block/`);
      onChange(!blocked);
    } catch (err) {
      setError(parseApiError(err, { fallback: t('Не вдалося. Спробуй ще раз.') }).generalError);
    } finally {
      setPending(false);
      setConfirming(false);
    }
  };

  return (
    <div className={styles.safetyActions}>
      <button
        className={styles.blockButton}
        onClick={blocked ? toggle : () => setConfirming(true)}
        type="button"
        disabled={pending}
      >
        {blocked ? t('Розблокувати') : t('Заблокувати')}
      </button>
      {!blocked && <ReportAction userId={userId} username={username} />}
      {error && <p role="alert">{error}</p>}
      {confirming && (
        <ConfirmDialog
          title={t('Заблокувати {name}?', { name: username })}
          text={t('Ви перестанете бачити одне одного на карті. Скасувати блокування можна будь-коли.')}
          confirmLabel={t('Так, заблокувати')}
          loadingLabel={t('Блокуємо…')}
          loading={pending}
          onConfirm={toggle}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
