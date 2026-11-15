import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

import { t } from '../i18n';
export default function PublicOnlyRoute() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-loading-screen">
        <div className="lane" aria-hidden="true">
          <span className="lane__dot" />
        </div>
        <p className="label">{t('Перевіряємо сесію…')}</p>
      </div>
    );
  }

  return isAuthenticated ? <Navigate to="/home" replace /> : <Outlet />;
}
