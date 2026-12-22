import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/apiErrors';
import { redirectToDiscordAuthorize, MissingDiscordClientIdError } from '../../utils/discordAuth';
import { DiscordIcon } from '../../components/icons';
import AuthLayout from './AuthLayout';
import form from './Form.module.css';

import { t } from '../../i18n';
const initialValues = { username: '', email: '', password: '', passwordConfirm: '' };

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const onDiscordRegister = () => {
    setError('');
    try {
      redirectToDiscordAuthorize();
    } catch (err) {
      setError(
        err instanceof MissingDiscordClientIdError
          ? t('Реєстрація через Discord тимчасово недоступна.')
          : t('Не вдалося почати реєстрацію через Discord. Спробуй ще раз.')
      );
    }
  };

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const validate = () => {
    const errors = {};
    if (values.username.trim().length < 3) errors.username = t('Мінімум 3 символи.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = t('Введи коректний email.');
    if (values.password.length < 8) errors.password = t('Мінімум 8 символів.');
    if (values.password !== values.passwordConfirm) errors.passwordConfirm = t('Паролі не збігаються.');
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;

    setPending(true);
    try {
      await register(values);
      navigate('/home', { replace: true });
    } catch (err) {
      const { fieldErrors: apiFieldErrors, generalError } = parseApiError(err, {
        fallback: t('Щось пішло не так під час створення акаунта. Спробуй ще раз.'),
      });

      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiFieldErrors }));
      }
      if (generalError && Object.keys(apiFieldErrors).length === 0) {
        setError(generalError);
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout
      eyebrow={t('Приєднуйся до клубу')}
      title={t('Почни свій забіг')}
      subtitle={t('Створи акаунт, щоб бачити активності та зʼявитися на карті.')}
      pending={pending}
      footer={
        <span>
          {t('Вже є акаунт?')}{' '}
          <Link to="/login" className={form.link}>
            {t('Увійти')}
          </Link>
        </span>
      }
    >
      <form className={form.form} onSubmit={onSubmit} noValidate>
        {error && (
          <p className={form.formError} role="alert">
            {error}
          </p>
        )}

        <div className={form.row}>
          <label className={form.field}>
            <span className={form.label}>{t('Юзернейм')}</span>
            <input
              className={`${form.input} ${fieldErrors.username ? form.inputError : ''}`}
              type="text"
              name="username"
              autoComplete="username"
              placeholder={t('нікнейм')}
              value={values.username}
              onChange={onChange}
              required
            />
            {fieldErrors.username && <span className={form.fieldError}>{fieldErrors.username}</span>}
          </label>

          <label className={form.field}>
            <span className={form.label}>Email</span>
            <input
              className={`${form.input} ${fieldErrors.email ? form.inputError : ''}`}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder="email@mail.com"
              value={values.email}
              onChange={onChange}
              required
            />
            {fieldErrors.email && <span className={form.fieldError}>{fieldErrors.email}</span>}
          </label>
        </div>

        <label className={form.field}>
          <span className={form.label}>{t('Пароль')}</span>
          <input
            className={`${form.input} ${fieldErrors.password ? form.inputError : ''}`}
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder={t('Мінімум 8 символів')}
            value={values.password}
            onChange={onChange}
            required
          />
          {fieldErrors.password && <span className={form.fieldError}>{fieldErrors.password}</span>}
        </label>

        <label className={form.field}>
          <span className={form.label}>{t('Підтвердження пароля')}</span>
          <input
            className={`${form.input} ${fieldErrors.passwordConfirm ? form.inputError : ''}`}
            type="password"
            name="passwordConfirm"
            autoComplete="new-password"
            placeholder={t('Введи ще раз')}
            value={values.passwordConfirm}
            onChange={onChange}
            required
          />
          {fieldErrors.passwordConfirm && (
            <span className={form.fieldError}>{fieldErrors.passwordConfirm}</span>
          )}
        </label>

        <button className={form.submit} type="submit" disabled={pending}>
          {pending ? t('Створюємо акаунт…') : t('Створити акаунт')}
        </button>

        <div className={form.divider}>
          <span>{t('або')}</span>
        </div>

        <button className={form.discordButton} type="button" onClick={onDiscordRegister} disabled={pending}>
          <DiscordIcon />
          {t('Зареєструватися через Discord')}
        </button>
      </form>
    </AuthLayout>
  );
}
