import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import { setMotion, setTheme, usePreferences } from '../../lib/preferences';
import { disablePush, enablePush, getPushState } from '../../lib/push';
import { parseApiError, remapKey } from '../../utils/apiErrors';
import { LANGUAGES, getLang, locale, setLang, t } from '../../i18n';
import styles from './Settings.module.css';

/** Сегментований перемикач: кілька варіантів, обраний — біла плитка */
function Segmented({ label, value, options, onChange, disabled }) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={`${styles.segment} ${value === o.value ? styles.segmentActive : ''}`}
          onClick={() => onChange(o.value)}
          disabled={disabled}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ title, hint, children }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {hint && <span className={styles.rowHint}>{hint}</span>}
      </div>
      <div className={styles.rowControl}>{children}</div>
    </div>
  );
}

function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={styles.switch}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    />
  );
}

export default function Settings() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const { theme, motion } = usePreferences();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pushState, setPushState] = useState('loading');

  useEffect(() => {
    getPushState().then(setPushState);
  }, []);

  const flash = (message) => {
    setNotice(message);
    setError('');
    setTimeout(() => setNotice(''), 3000);
  };

  // часткове оновлення профілю з одразу видимим результатом
  const patch = async (fields, okMessage) => {
    setSaving(true);
    setError('');
    const previous = Object.fromEntries(Object.keys(fields).map((k) => [k, user?.[k]]));
    updateUser(fields);
    try {
      const { data } = await api.patch('/users/me/', fields);
      updateUser(data);
      if (okMessage) flash(okMessage);
    } catch (err) {
      updateUser(previous);
      setError(parseApiError(err, { fallback: t('Не вдалося зберегти. Спробуй ще раз.') }).generalError);
    } finally {
      setSaving(false);
    }
  };

  const hiddenUntil = user?.hidden_until ? new Date(user.hidden_until) : null;
  const isHiddenNow = hiddenUntil && hiddenUntil > new Date();

  const hideFor = (hours) => {
    const until = new Date();
    if (hours === 'morning') {
      until.setDate(until.getDate() + (until.getHours() >= 8 ? 1 : 0));
      until.setHours(8, 0, 0, 0);
    } else {
      until.setHours(until.getHours() + hours);
    }
    patch({ hidden_until: until.toISOString() }, t('Тебе не видно на карті до {time}', {
      time: until.toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }),
    }));
  };

  const togglePush = async (on) => {
    setError('');
    try {
      if (on) await enablePush();
      else await disablePush();
      setPushState(on ? 'on' : 'off');
      flash(on ? t('Сповіщення увімкнено') : t('Сповіщення вимкнено'));
    } catch (err) {
      setPushState(await getPushState());
      setError(err?.message === 'denied'
        ? t('Браузер заборонив сповіщення. Дозволь їх у налаштуваннях сайту.')
        : t('Не вдалося змінити сповіщення.'));
    }
  };

  const exportData = async () => {
    try {
      const { data } = await api.get('/users/me/export/');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scalaris-${user?.username || 'data'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(t('Не вдалося підготувати файл. Спробуй пізніше.'));
    }
  };

  const pushHint = {
    loading: t('Перевіряємо…'),
    unsupported: t('Цей браузер не підтримує push. На iPhone — додай Scalaris на початковий екран.'),
    unconfigured: t('Push ще не налаштовано на сервері.'),
    denied: t('Заблоковано в налаштуваннях браузера.'),
    on: t('Запрошення й запити в друзі прийдуть, навіть коли застосунок закрито.'),
    off: t('Запрошення й запити в друзі прийдуть, навіть коли застосунок закрито.'),
  }[pushState];

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <PageTopbar />

      <main className={styles.content}>
        <h1 className={`page-title ${styles.title}`}>{t('Налаштування')}</h1>

        {(notice || error) && (
          <p className={error ? styles.error : styles.notice} role={error ? 'alert' : 'status'}>
            {error || notice}
          </p>
        )}

        {/* ---------- Приватність ---------- */}
        <section className={styles.section} aria-labelledby="s-privacy">
          <h2 id="s-privacy" className={styles.sectionTitle}>{t('Приватність')}</h2>

          <Row title={t('Показувати мене на карті')} hint={t('Вимкни — і ніхто не побачить, де ти.')}>
            <Switch
              checked={user?.is_visible_on_map ?? true}
              onChange={(v) => patch({ is_visible_on_map: v })}
              label={t('Показувати мене на карті')}
              disabled={saving}
            />
          </Row>

          <Row
            title={t('Сховатися на час')}
            hint={isHiddenNow
              ? t('Тебе не видно до {time}', { time: hiddenUntil.toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }) })
              : t('Тимчасова невидимість — потім знову з’явишся сам(а).')}
          >
            <div className={styles.chips}>
              {isHiddenNow ? (
                <button type="button" className={styles.chip} onClick={() => patch({ hidden_until: null }, t('Тебе знову видно'))}>
                  {t('З’явитися')}
                </button>
              ) : (
                <>
                  <button type="button" className={styles.chip} onClick={() => hideFor(1)}>{t('1 год')}</button>
                  <button type="button" className={styles.chip} onClick={() => hideFor(3)}>{t('3 год')}</button>
                  <button type="button" className={styles.chip} onClick={() => hideFor('morning')}>{t('До ранку')}</button>
                </>
              )}
            </div>
          </Row>

          <Row title={t('Хто бачить мій телефон')}>
            <Segmented
              label={t('Хто бачить мій телефон')}
              value={user?.phone_visibility || 'friends'}
              onChange={(v) => patch({ phone_visibility: v })}
              disabled={saving}
              options={[
                { value: 'everyone', label: t('Усі') },
                { value: 'friends', label: t('Друзі') },
                { value: 'nobody', label: t('Ніхто') },
              ]}
            />
          </Row>

          <Row
            title={t('Моя позиція для незнайомців')}
            hint={t('Приблизна — точка в межах ~200 м. Друзі завжди бачать точно.')}
          >
            <Segmented
              label={t('Моя позиція для незнайомців')}
              value={user?.location_precision || 'approximate'}
              onChange={(v) => patch({ location_precision: v })}
              disabled={saving}
              options={[
                { value: 'approximate', label: t('Приблизна') },
                { value: 'exact', label: t('Точна') },
              ]}
            />
          </Row>

          <Link to="/blocked-users" className={styles.linkRow}>
            {t('Заблоковані користувачі')} <span aria-hidden="true">→</span>
          </Link>
        </section>

        {/* ---------- Сповіщення ---------- */}
        <section className={styles.section} aria-labelledby="s-push">
          <h2 id="s-push" className={styles.sectionTitle}>{t('Сповіщення')}</h2>
          <Row title={t('Push-сповіщення на цьому пристрої')} hint={pushHint}>
            <Switch
              checked={pushState === 'on'}
              onChange={togglePush}
              label={t('Push-сповіщення на цьому пристрої')}
              disabled={!['on', 'off'].includes(pushState)}
            />
          </Row>
          <Row
            title={t('Друзі в русі')}
            hint={t('Повідомляти, коли друг поруч починає активність, — щоб приєднатися.')}
          >
            <Switch
              checked={user?.notify_friends_nearby ?? false}
              onChange={(v) => patch({ notify_friends_nearby: v })}
              label={t('Друзі в русі')}
              disabled={saving}
            />
          </Row>
        </section>

        {/* ---------- Вигляд ---------- */}
        <section className={styles.section} aria-labelledby="s-look">
          <h2 id="s-look" className={styles.sectionTitle}>{t('Вигляд')}</h2>
          <Row title={t('Мова')}>
            <Segmented
              label={t('Мова')}
              value={getLang()}
              onChange={setLang}
              options={LANGUAGES.map((l) => ({ value: l.id, label: l.label }))}
            />
          </Row>
          <Row title={t('Тема')}>
            <Segmented
              label={t('Тема')}
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'system', label: t('Як у системі') },
                { value: 'light', label: t('Світла') },
                { value: 'dark', label: t('Темна') },
              ]}
            />
          </Row>
          <Row title={t('Менше анімації')} hint={t('Вимикає рух інтерфейсу на цьому пристрої.')}>
            <Switch
              checked={motion === 'reduced'}
              onChange={(v) => setMotion(v ? 'reduced' : 'system')}
              label={t('Менше анімації')}
            />
          </Row>
        </section>

        {/* ---------- Акаунт ---------- */}
        <section className={styles.section} aria-labelledby="s-account">
          <h2 id="s-account" className={styles.sectionTitle}>{t('Акаунт')}</h2>
          <EmailForm user={user} onSaved={(data) => { updateUser(data); flash(t('Пошту змінено')); }} />
          <PasswordForm user={user} onSaved={() => { updateUser({ has_password: true }); flash(t('Пароль збережено')); }} />

          <div className={styles.accountActions}>
            <button type="button" className={styles.ghostButton} onClick={exportData}>
              {t('Завантажити мої дані')}
            </button>
            <DeleteAccount
              user={user}
              onDeleted={async () => {
                try { await logout(); } catch { /* сесії вже немає */ }
                navigate('/', { replace: true });
              }}
            />
          </div>
        </section>
      </main>
    </div>
  );
}

function EmailForm({ user, onSaved }) {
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
      <label className={styles.field}>
        <span className={styles.label}>{t('Пошта')}</span>
        <input
          className={`${styles.input} ${errors.email ? styles.inputError : ''}`}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
      </label>
      {changed && user?.has_password && (
        <label className={styles.field}>
          <span className={styles.label}>{t('Пароль для підтвердження')}</span>
          <input
            className={`${styles.input} ${errors.password ? styles.inputError : ''}`}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {errors.password && <span className={styles.fieldError}>{errors.password}</span>}
        </label>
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

function PasswordForm({ user, onSaved }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ current_password: '', password: '', password_confirm: '' });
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
      setValues({ current_password: '', password: '', password_confirm: '' });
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

  const field = (name, label, autoComplete) => {
    const fieldError = errors[remapKey(name)] || errors[name];
    return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input
        className={`${styles.input} ${fieldError ? styles.inputError : ''}`}
        type="password"
        name={name}
        autoComplete={autoComplete}
        value={values[name]}
        onChange={onChange}
      />
      {fieldError && <span className={styles.fieldError}>{fieldError}</span>}
    </label>
    );
  };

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

function DeleteAccount({ user, onDeleted }) {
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
      setError(parseApiError(err, { fallback: t('Не вдалося видалити акаунт.') }).generalError);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button type="button" className={styles.dangerButton} onClick={() => setOpen(true)}>
        {t('Видалити акаунт')}
      </button>
      {open && createPortal(
        <ConfirmDialog
          title={t('Видалити акаунт назавжди?')}
          text={t('Профіль, друзі, історія й повідомлення зникнуть без можливості відновити.')}
          confirmLabel={t('Видалити')}
          loadingLabel={t('Видаляємо…')}
          loading={pending}
          onConfirm={confirmDelete}
          onCancel={() => { setOpen(false); setValue(''); setError(''); }}
        >
          <label className={styles.dialogField}>
            <span className={styles.label}>
              {hasPassword ? t('Твій пароль') : t('Напиши «ВИДАЛИТИ»')}
            </span>
            <input
              className={`${styles.input} ${error ? styles.inputError : ''}`}
              type={hasPassword ? 'password' : 'text'}
              autoComplete={hasPassword ? 'current-password' : 'off'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            {error && <span className={styles.fieldError}>{error}</span>}
          </label>
        </ConfirmDialog>,
        document.body,
      )}
    </>
  );
}
