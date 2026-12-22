import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import ConfirmDialog from '../ConfirmDialog/ConfirmDialog';

/** «Вийти з акаунту?» — спільний для меню і профілю. */
export default function LogoutDialog({ onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const confirm = async () => {
    setLoggingOut(true);
    await logout();
    onClose();
    navigate('/', { replace: true });
  };

  return (
    <ConfirmDialog
      title={t('Вийти з акаунту?')}
      text={t('Доведеться увійти знову, щоб продовжити користуватись застосунком.')}
      confirmLabel={t('Так, вийти')}
      loadingLabel={t('Виходимо…')}
      loading={loggingOut}
      onConfirm={confirm}
      onCancel={onClose}
    />
  );
}
