import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/apiErrors';
import { getDiscordRedirectUri, claimDiscordCallback, verifyDiscordState } from '../../utils/discordAuth';
import styles from './OAuthCallback.module.css';

import { t } from '../../i18n';
export default function DiscordCallback() {
  const navigate = useNavigate();
  const { isAuthenticated, loading, loginWithDiscord, updateUser } = useAuth();
  const [error, setError] = useState('');

  // Validate the OAuth redirect params once, before any async work. This
  // runs during render (pure, no side effects) so it never trips the
  // "setState synchronously in an effect" lint rule — the early errors are
  // derived state, not state we mutate inside the effect body.
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const oauthError = params.get('error');
  // state перевіряється один раз на завантаження сторінки (він одноразовий)
  const [stateValid] = useState(() => (code ? verifyDiscordState(params.get('state')) : true));

  const initialError = oauthError
    ? t('Discord відхилив запит на авторизацію.')
    : !code
      ? t('Не отримано код авторизації від Discord.')
      : !stateValid
        ? t('Запит на вхід застарів або прийшов не від нас. Спробуй увійти ще раз.')
        : '';

  useEffect(() => {
    if (loading) return;
    if (initialError) return;
    if (!claimDiscordCallback(code)) {
      return;
    }

    if (isAuthenticated) {
      api
        .post('/users/oauth/discord/link/', {
          code,
          redirect_uri: getDiscordRedirectUri(),
        })
        .then(({ data }) => {
          updateUser(data);
          navigate('/profile', { replace: true });
        })
        .catch((err) => {
          if (err.response?.status === 409) {
            setError(t('Цей Discord-акаунт вже прив’язано до іншого користувача.'));
          } else {
            setError(t('Не вдалося підключити Discord. Спробуй ще раз.'));
          }
        });
      return;
    }

    loginWithDiscord(code)
      .then(() => {
        navigate('/home', { replace: true });
      })
      .catch((err) => {
        const { generalError } = parseApiError(err, {
          fallback: t('Не вдалося увійти через Discord. Спробуй ще раз.'),
        });
        setError(generalError);
      });
    // код обробляємо рівно раз — коли стан авторизації вже відомий
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, isAuthenticated]);

  const backTarget = isAuthenticated ? '/profile' : '/login';
  const backLabel = isAuthenticated ? t('← Назад до профілю') : t('← Назад до входу');

  return (
    <div className={styles.screen}>
      {(error || initialError) ? (
        <div className={styles.overlayState}>
          <p>{error || initialError}</p>
          <button className={styles.backLink} onClick={() => navigate(backTarget, { replace: true })} type="button">
            {backLabel}
          </button>
        </div>
      ) : (
        <div className={styles.overlayState}>
          <div className="lane" aria-hidden="true">
            <span className="lane__dot" />
          </div>
          <p>{t('Зʼєднуємось із Discord…')}</p>
        </div>
      )}
    </div>
  );
}
