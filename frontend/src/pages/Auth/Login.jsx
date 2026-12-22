import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/apiErrors';
import { redirectToDiscordAuthorize, MissingDiscordClientIdError } from '../../utils/discordAuth';
import { DiscordIcon } from '../../components/icons';
import AuthLayout from './AuthLayout';
import form from './Form.module.css';

import { t } from '../../i18n';
export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/home';

  const [values, setValues] = useState({ login: '', password: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const onDiscordLogin = () => {
    setError('');
    try {
      redirectToDiscordAuthorize();
    } catch (err) {
      setError(
        err instanceof MissingDiscordClientIdError
          ? t('Вхід через Discord тимчасово недоступний.')
          : t('Не вдалося почати вхід через Discord. Спробуй ще раз.')
      );
    }
  };

  const onChange = (e) => {
    setValues((v) => ({ ...v, [e.target.name]: e.target.value }));
    if (error) setError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      await login(values.login, values.password);
      navigate(from, { replace: true });
    } catch (err) {
      const { generalError } = parseApiError(err, {
        fallback: t('Неправильний email/юзернейм або пароль. Спробуй ще раз.'),
      });
      setError(generalError);
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout
      eyebrow={t('З поверненням')}
      title={t('Зашнуровуйся')}
      subtitle={t('Увійди, щоб продовжити з того самого місця.')}
      pending={pending}
      footer={
        <span>
          {t('Вперше тут?')}{' '}
          <Link to="/register" className={form.link}>
            {t('Створити акаунт')}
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

        <label className={form.field}>
          <span className={form.label}>{t('Email або юзернейм')}</span>
          <input
            className={form.input}
            type="text"
            name="login"
            autoComplete="username"
            inputMode="email"
            placeholder="you@scalaris.app"
            value={values.login}
            onChange={onChange}
            required
          />
        </label>

        <label className={form.field}>
          <span className={form.label}>{t('Пароль')}</span>
          <input
            className={form.input}
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={values.password}
            onChange={onChange}
            required
          />
        </label>

        <div className={form.forgotRow}>
          <Link to="/forgot-password" className={form.textLink}>
            {t('Забули пароль?')}
          </Link>
        </div>

        <button className={form.submit} type="submit" disabled={pending}>
          {pending ? t('Заходимо…') : t('Вхід')}
        </button>

        <div className={form.divider}>
          <span>{t('або')}</span>
        </div>

        <button className={form.discordButton} type="button" onClick={onDiscordLogin} disabled={pending}>
          <DiscordIcon />
          {t('Увійти через Discord')}
        </button>
      </form>
    </AuthLayout>
  );
}
