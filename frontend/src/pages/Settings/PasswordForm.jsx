import { useState } from 'react';
import api from '../../api/axios';
import { parseApiError, remapKey } from '../../utils/apiErrors';
import { t } from '../../i18n';
import { Field, Row } from './controls';
import styles from './Settings.module.css';

const EMPTY = { current_password: '', password: '', password_confirm: '' };

export default function PasswordForm({ user, onSaved }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState({});
  const hasPassword = user?.has_password ?? true;

  const onChange = (e) => setValues((v) => ({ ...v, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setPending(true);
    setErrors({});
    try {
      await api.post('/users/me/password/', values);
      setValues(EMPTY);
      setOpen(false);
      onSaved();
    } catch (err) {
      const parsed = parseApiError(err, { fallback: t('Не вдалося змінити пароль.') });
      setErrors({ ...parsed.fieldErrors, general: parsed.generalError });
    } finally {
      setPending(false);
    }
  };

  if (!open) {
    return (
      <Row
        title={t('Пароль')}
        hint={hasPassword ? null : t('Ти входиш через Discord. Встанови пароль, щоб мати запасний вхід.')}
      >
        <button type="button" className={styles.chip} onClick={() => setOpen(true)}>
          {hasPassword ? t('Змінити') : t('Встановити')}
        </button>
      </Row>
    );
  }

  const field = (name, label, autoComplete) => (
    <Field
      label={label}
      error={errors[remapKey(name)]}
      type="password"
      name={name}
      autoComplete={autoComplete}
      value={values[name]}
      onChange={onChange}
    />
  );

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {hasPassword && field('current_password', t('Поточний пароль'), 'current-password')}
      {field('password', t('Новий пароль'), 'new-password')}
      {field('password_confirm', t('Повтори новий пароль'), 'new-password')}
      {errors.general && !Object.keys(errors).some((k) => k !== 'general') && (
        <p className={styles.fieldError}>{errors.general}</p>
      )}
      <div className={styles.formActions}>
        <button type="button" className={styles.ghostButton} onClick={() => setOpen(false)}>{t('Скасувати')}</button>
        <button type="submit" className={styles.primaryButton} disabled={pending}>
          {pending ? t('Зберігаємо…') : t('Зберегти пароль')}
        </button>
      </div>
    </form>
  );
}
