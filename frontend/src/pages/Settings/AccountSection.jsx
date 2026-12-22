import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { downloadJson } from '../../lib/download';
import { t } from '../../i18n';
import { Section } from './controls';
import DeleteAccount from './DeleteAccount';
import EmailForm from './EmailForm';
import PasswordForm from './PasswordForm';
import styles from './Settings.module.css';

export default function AccountSection({ onNotice, onError }) {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();

  const exportData = async () => {
    try {
      const { data } = await api.get('/users/me/export/');
      downloadJson(data, `scalaris-${user?.username || 'data'}.json`);
    } catch {
      onError(t('Не вдалося підготувати файл. Спробуй пізніше.'));
    }
  };

  const onDeleted = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <Section id="s-account" title={t('Акаунт')}>
      <EmailForm user={user} onSaved={(data) => { updateUser(data); onNotice(t('Пошту змінено')); }} />
      <PasswordForm
        user={user}
        onSaved={() => { updateUser({ has_password: true }); onNotice(t('Пароль збережено')); }}
      />
      <div className={styles.accountActions}>
        <button type="button" className={styles.ghostButton} onClick={exportData}>
          {t('Завантажити мої дані')}
        </button>
        <DeleteAccount user={user} onDeleted={onDeleted} />
      </div>
    </Section>
  );
}
