import { useState } from 'react';
import api from '../../api/axios';
import PageTopbar from '../../components/PageTopbar/PageTopbar';
import { useAuth } from '../../context/AuthContext';
import useToast from '../../hooks/useToast';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import AccountSection from './AccountSection';
import AppearanceSection from './AppearanceSection';
import NotificationsSection from './NotificationsSection';
import PrivacySection from './PrivacySection';
import styles from './Settings.module.css';

export default function Settings() {
  const { user, updateUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [notice, showNotice] = useToast(3000);
  const [error, setError] = useState('');

  const onNotice = (message) => {
    setError('');
    showNotice(message);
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
      if (okMessage) onNotice(okMessage);
    } catch (err) {
      updateUser(previous);
      const fallback = t('Не вдалося зберегти. Спробуй ще раз.');
      setError(parseApiError(err, { fallback }).generalError || fallback);
    } finally {
      setSaving(false);
    }
  };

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

        <PrivacySection user={user} saving={saving} patch={patch} />
        <NotificationsSection user={user} saving={saving} patch={patch} onNotice={onNotice} onError={setError} />
        <AppearanceSection />
        <AccountSection onNotice={onNotice} onError={setError} />
      </main>
    </div>
  );
}
