import { useState } from 'react';
import api from '../../api/axios';
import { parseApiError } from '../../utils/apiErrors';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { t } from '../../i18n';
import { Field } from './controls';
import styles from './Settings.module.css';

export default function DeleteAccount({ user, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const hasPassword = user?.has_password ?? true;

  const confirmDelete = async () => {
    setPending(true);
    setError('');
    try {
      await api.post('/users/me/delete/', hasPassword ? { password: value } : { confirm: value });
      setOpen(false);
      onDeleted();
    } catch (err) {
      // «неправильний пароль» приходить під полем, решта — загальною помилкою
      const { fieldErrors, generalError } = parseApiError(err, { fallback: t('Не вдалося видалити акаунт.') });
      setError(fieldErrors.password || fieldErrors.confirm || generalError);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button type="button" className={styles.dangerButton} onClick={() => setOpen(true)}>
        {t('Видалити акаунт')}
      </button>
      {open && (
        <ConfirmDialog
          title={t('Видалити акаунт назавжди?')}
          text={t('Профіль, друзі, історія й повідомлення зникнуть без можливості відновити.')}
          confirmLabel={t('Видалити')}
          loadingLabel={t('Видаляємо…')}
          loading={pending}
          onConfirm={confirmDelete}
          onCancel={() => { setOpen(false); setValue(''); setError(''); }}
        >
          <Field
            className={styles.dialogField}
            label={hasPassword ? t('Твій пароль') : t('Напиши «ВИДАЛИТИ»')}
            error={error}
            type={hasPassword ? 'password' : 'text'}
            autoComplete={hasPassword ? 'current-password' : 'off'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </ConfirmDialog>
      )}
    </>
  );
}
