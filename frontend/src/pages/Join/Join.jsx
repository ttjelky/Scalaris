import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { joinByCode } from '../../api/activities';
import { useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/apiErrors';
import { t } from '../../i18n';
import styles from './Join.module.css';

/**
 * /join/<код> — запрошення посиланням. Незалогіненого просимо увійти й
 * запам'ятовуємо код: після входу Home поверне сюди.
 */
export default function Join() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, loading } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) {
      try {
        sessionStorage.setItem('scalaris:join', code);
      } catch {
        // без сховища після входу доведеться відкрити посилання ще раз
      }
      return;
    }
    joinByCode(code)
      .then(({ data, status }) => {
        if (status === 202) navigate('/home', { replace: true });
        else navigate('/home', { replace: true, state: { openActivity: data.id } });
      })
      .catch((err) => setError(parseApiError(err, { fallback: t('Посилання недійсне.') }).generalError));
  }, [code, isAuthenticated, loading, navigate]);

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true"><span /><span /><span /></div>
      <main className={styles.card}>
        <span className={styles.dot} aria-hidden="true" />
        {!loading && !isAuthenticated ? (
          <>
            <h1 className={styles.title}>{t('Тебе кличуть на активність')}</h1>
            <p className={styles.text}>{t('Увійди або зареєструйся — і одразу потрапиш до компанії.')}</p>
            <div className={styles.actions}>
              <Link to="/register" className={styles.primary}>{t('Зареєструватися')}</Link>
              <Link to="/login" className={styles.ghost}>{t('Увійти')}</Link>
            </div>
          </>
        ) : error ? (
          <>
            <h1 className={styles.title}>{t('Не вийшло')}</h1>
            <p className={styles.text}>{error}</p>
            <div className={styles.actions}>
              <Link to="/home" className={styles.primary}>{t('На карту')}</Link>
            </div>
          </>
        ) : (
          <>
            <h1 className={styles.title}>{t('Приєднуємо…')}</h1>
            <div className="lane" aria-hidden="true"><span className="lane__dot" /></div>
          </>
        )}
      </main>
    </div>
  );
}
