import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import { Field } from './controls';
import styles from './Settings.module.css';

export default function EmailForm({ user, onSaved }) {
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => setEmail(user?.email || ''), [user?.email]);

  const submit = async (e) => {
    e.preventDefault();
    setPending(true);
    setErrors({});
    try {
      const { data } = await api.post('/users/me/email/', { email, password });
      setPassword('');
      onSaved(data);
    } catch (err) {
      const parsed = parseApiError(err, { fallback: t('Не вдалося змінити пошту.') });
      setErrors({ ...parsed.fieldErrors, general: parsed.generalError });
    } finally {
      setPending(false);
    }
  };

  const changed = email.trim() && email.trim() !== user?.email;

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <Field
        label={t('Пошта')}
        error={errors.email}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {changed && user?.has_password && (
        <Field
          label={t('Пароль для підтвердження')}
          error={errors.password}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      )}
      {errors.general && !errors.email && !errors.password && <p className={styles.fieldError}>{errors.general}</p>}
      {changed && (
        <button className={styles.primaryButton} type="submit" disabled={pending}>
          {pending ? t('Зберігаємо…') : t('Змінити пошту')}
        </button>
      )}
    </form>
  );
}
